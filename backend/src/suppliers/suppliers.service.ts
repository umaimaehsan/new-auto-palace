/**
 * Suppliers: profile CRUD, deactivate, and recording payments to a supplier.
 * - Opening balance becomes the first ledger row (never a stored number).
 * - A supplier with purchases or ledger rows can only be deactivated, never deleted (SRS 3.7).
 * - Every change writes an audit row inside the same transaction.
 */
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Supplier, SupplierLedgerEntry, SupplierPayment } from './supplier.entities';
import { CreateSupplierDto, QueryLedgerDto, QuerySuppliersDto, RecordPaymentDto, UpdateSupplierDto } from './suppliers.dto';
import { SupplierLedgerService } from './supplier-ledger.service';
import { Purchase } from '../purchases/purchase.entities';
import { AuditService } from '../audit/audit.service';
import { diffForAudit } from '../audit/audit.sanitizer';
import { RequestActor } from '../common/interfaces/authenticated-user';
import { round2, todayInShop } from '../common/utils/money';
import { buildMeta } from '../common/utils/paginate';

const BALANCE_SQL = '(SELECT COALESCE(SUM(l.credit - l.debit), 0) FROM supplier_ledger_entries l WHERE l.supplier_id = s.id)';

@Injectable()
export class SuppliersService {
  constructor(
    @InjectRepository(Supplier) private suppliers: Repository<Supplier>,
    @InjectDataSource() private ds: DataSource,
    private ledger: SupplierLedgerService,
    private audit: AuditService,
  ) {}

  // ------------------------------------------------------------ READ
  async findAll(q: QuerySuppliersDto) {
    const qb = this.suppliers.createQueryBuilder('s').orderBy('s.name', 'ASC').addOrderBy('s.id', 'ASC');
    if (q.status) qb.andWhere('s.isActive = :active', { active: q.status === 'active' });
    if (q.hasBalance) qb.andWhere(`${BALANCE_SQL} > 0`);
    if (q.q) qb.andWhere('(s.name ILIKE :q OR s.contactPerson ILIKE :q OR s.phone ILIKE :q OR s.city ILIKE :q)', { q: `%${q.q}%` });

    const page = q.page ?? 1;
    const limit = q.limit ?? 10;
    const [rows, total] = await qb.skip((page - 1) * limit).take(limit).getManyAndCount();
    const withMoney = await this.attachBalances(rows);
    return { items: withMoney, meta: buildMeta(total, page, limit) };
  }

  // One grouped query gives the balance + purchase totals of every supplier on the page
  private async attachBalances(rows: Supplier[]) {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const balances: { supplier_id: string; balance: string }[] = await this.ds.query(
      'SELECT supplier_id, SUM(credit - debit) AS balance FROM supplier_ledger_entries WHERE supplier_id = ANY($1) GROUP BY supplier_id', [ids],
    );
    const purchases: { supplier_id: string; total: string; bills: string }[] = await this.ds.query(
      `SELECT supplier_id, SUM(total) AS total, COUNT(*) AS bills FROM purchases WHERE status = 'posted' AND supplier_id = ANY($1) GROUP BY supplier_id`, [ids],
    );
    return rows.map((s) => {
      const b = balances.find((x) => x.supplier_id === s.id);
      const p = purchases.find((x) => x.supplier_id === s.id);
      return { ...s, balance: round2(Number(b?.balance ?? 0)), totalPurchased: round2(Number(p?.total ?? 0)), billCount: Number(p?.bills ?? 0) };
    });
  }

  async findOne(id: string) {
    const supplier = await this.suppliers.findOne({ where: { id } });
    if (!supplier) throw new NotFoundException('Supplier not found.');
    const [withMoney] = await this.attachBalances([supplier]);
    const paid = await this.ds.getRepository(SupplierPayment).createQueryBuilder('p').select('COALESCE(SUM(p.amount),0)', 'sum').where('p.supplierId = :id', { id }).getRawOne();
    const open = await this.ds.getRepository(Purchase).createQueryBuilder('p')
      .select('COUNT(*)', 'count').addSelect('COALESCE(SUM(p.total - p.paidAmount),0)', 'due')
      .where("p.supplierId = :id AND p.status = 'posted' AND p.paidAmount < p.total", { id }).getRawOne();
    return { ...withMoney, totalPaid: round2(Number(paid.sum)), openBills: Number(open.count), openBillsDue: round2(Number(open.due)) };
  }

  // Cards on top of the Suppliers screen
  async stats() {
    const total = await this.suppliers.count();
    const active = await this.suppliers.count({ where: { isActive: true } });
    const payable = await this.ledger.payableSummary();
    const open = await this.ds.getRepository(Purchase).createQueryBuilder('p')
      .select('COUNT(*)', 'count').addSelect('COALESCE(SUM(p.total - p.paidAmount),0)', 'due')
      .where("p.status = 'posted' AND p.paidAmount < p.total").getRawOne();
    return { total, active, inactive: total - active, ...payable, openBills: Number(open.count), openBillsDue: round2(Number(open.due)) };
  }

  // ------------------------------------------------------------ CREATE / UPDATE
  async create(dto: CreateSupplierDto, actor: RequestActor) {
    await this.checkDuplicate(dto.name, dto.phone);
    const id = await this.ds.transaction(async (em) => {
      const supplier = await em.save(
        Supplier,
        em.create(Supplier, {
          name: dto.name, phone: dto.phone, contactPerson: dto.contactPerson ?? null, city: dto.city ?? null,
          address: dto.address ?? null, notes: dto.notes ?? null,
        }),
      );
      // The opening balance is the first ledger row
      const opening = round2(dto.openingBalance ?? 0);
      if (opening > 0) {
        await this.ledger.addEntry(em, {
          supplierId: supplier.id, type: 'OPENING', credit: opening, description: 'Opening balance brought forward',
          referenceType: 'supplier', referenceId: supplier.id, entryDate: todayInShop(), actor,
        });
      }
      await this.audit.log(
        { actor, action: 'CREATE', entityType: 'supplier', entityId: supplier.id, entityLabel: supplier.name, details: { phone: supplier.phone, city: supplier.city, openingBalance: opening } },
        em,
      );
      return supplier.id;
    });
    return this.findOne(id);
  }

  async update(id: string, dto: UpdateSupplierDto, actor: RequestActor) {
    const supplier = await this.suppliers.findOne({ where: { id } });
    if (!supplier) throw new NotFoundException('Supplier not found.');
    await this.checkDuplicate(dto.name ?? supplier.name, dto.phone ?? supplier.phone, id);

    const fields = ['name', 'phone', 'contactPerson', 'city', 'address', 'notes'] as const;
    const changes: Record<string, any> = {};
    for (const f of fields) if (dto[f] !== undefined) changes[f] = dto[f];
    const before: Record<string, any> = {};
    Object.keys(changes).forEach((k) => (before[k] = (supplier as any)[k]));

    await this.ds.transaction(async (em) => {
      if (Object.keys(changes).length) await em.update(Supplier, id, changes);
      await this.audit.log(
        { actor, action: 'UPDATE', entityType: 'supplier', entityId: id, entityLabel: supplier.name, details: { changes: diffForAudit(before, changes) } },
        em,
      );
    });
    return this.findOne(id);
  }

  async setActive(id: string, isActive: boolean, actor: RequestActor) {
    const supplier = await this.suppliers.findOne({ where: { id } });
    if (!supplier) throw new NotFoundException('Supplier not found.');
    if (supplier.isActive === isActive) return { id, isActive };
    await this.ds.transaction(async (em) => {
      await em.update(Supplier, id, { isActive });
      await this.audit.log({ actor, action: isActive ? 'ACTIVATE' : 'DEACTIVATE', entityType: 'supplier', entityId: id, entityLabel: supplier.name }, em);
    });
    return { id, isActive };
  }

  // A supplier that was never used can be removed. Otherwise it can only be deactivated (history stays).
  async remove(id: string, actor: RequestActor) {
    const supplier = await this.suppliers.findOne({ where: { id } });
    if (!supplier) throw new NotFoundException('Supplier not found.');
    const purchases = await this.ds.getRepository(Purchase).count({ where: { supplierId: id } });
    const ledgerRows = await this.ds.getRepository(SupplierLedgerEntry).count({ where: { supplierId: id } });
    if (purchases > 0 || ledgerRows > 0) {
      throw new ConflictException('This supplier has purchases or ledger entries, so it cannot be deleted. Deactivate it instead.');
    }
    await this.ds.transaction(async (em) => {
      await em.delete(Supplier, id);
      await this.audit.log({ actor, action: 'DELETE', entityType: 'supplier', entityId: id, entityLabel: supplier.name }, em);
    });
    return { id, deleted: true };
  }

  // ------------------------------------------------------------ PAYMENT
  async recordPayment(supplierId: string, dto: RecordPaymentDto, actor: RequestActor) {
    const supplier = await this.suppliers.findOne({ where: { id: supplierId } });
    if (!supplier) throw new NotFoundException('Supplier not found.');
    const amount = round2(dto.amount);

    return this.ds.transaction(async (em) => {
      // Paying a specific bill: it must be this supplier's posted bill and the amount cannot be more than is due.
      if (dto.purchaseId) {
        const purchase = await em.findOne(Purchase, { where: { id: dto.purchaseId }, lock: { mode: 'pessimistic_write' } });
        if (!purchase || purchase.supplierId !== supplierId) throw new BadRequestException('That purchase bill does not belong to this supplier.');
        if (purchase.status !== 'posted') throw new BadRequestException('Payments can only be made against a posted purchase.');
        const due = round2(purchase.total - purchase.paidAmount);
        if (amount > due) throw new BadRequestException(`This bill has only Rs. ${due} left to pay.`);
        await em.update(Purchase, purchase.id, { paidAmount: round2(purchase.paidAmount + amount) });
      }

      const payment = await em.save(
        SupplierPayment,
        em.create(SupplierPayment, {
          supplierId, purchaseId: dto.purchaseId ?? null, amount, method: dto.method as any, reference: dto.reference ?? null,
          paymentDate: dto.paymentDate ?? todayInShop(), note: dto.note ?? null, createdById: actor.id, createdByUsername: actor.username,
        }),
      );
      const row = await this.ledger.addEntry(em, {
        supplierId, type: 'PAYMENT', debit: amount, referenceType: 'supplier_payment', referenceId: payment.id,
        description: `Payment by ${dto.method.toLowerCase()}${dto.reference ? ` (${dto.reference})` : ''}${dto.note ? ` - ${dto.note}` : ''}`,
        entryDate: payment.paymentDate, actor,
      });
      await this.audit.log(
        { actor, action: 'PAYMENT', entityType: 'supplier', entityId: supplierId, entityLabel: supplier.name, details: { amount, method: dto.method, purchaseId: dto.purchaseId ?? null, balanceAfter: row.balanceAfter } },
        em,
      );
      return { payment, balanceAfter: row.balanceAfter, advance: row.balanceAfter < 0 };
    });
  }

  // ------------------------------------------------------------ LEDGER
  async statement(id: string, q: QueryLedgerDto) {
    const supplier = await this.findOne(id);
    return { supplier, ...(await this.ledger.statement(id, q)) };
  }

  async fullStatement(id: string, q: QueryLedgerDto) {
    const supplier = await this.findOne(id);
    return { supplier, ...(await this.ledger.report(id, q)) };
  }

  async exportStatement(id: string, q: QueryLedgerDto) {
    const { supplier, items, summary } = await this.fullStatement(id, q);
    return items.map(r => ({
      supplier: supplier.name, contact: supplier.contactPerson, phone: supplier.phone, city: supplier.city, address: supplier.address,
      entryId: r.id, date: r.entryDate, type: r.entryType, description: r.description, bill: r.purchaseNumber,
      supplierInvoice: r.invoiceNumber, method: r.method, paymentReference: r.paymentReference, note: r.note,
      debit: r.debit, credit: r.credit, balance: r.balanceAfter, recordedBy: r.createdByUsername,
      recordedAt: r.createdAt, referenceType: r.referenceType, referenceId: r.referenceId,
      periodFrom: q.from ?? '', periodTo: q.to ?? '', openingBalance: summary.balanceForward,
      periodClosingBalance: summary.balanceAtEnd, currentBalance: supplier.balance,
    }));
  }

  // ------------------------------------------------------------ helpers
  // Same name + phone = same supplier (the database also has a unique index as a safety net)
  private async checkDuplicate(name: string, phone: string, exceptId?: string) {
    const found = await this.suppliers.createQueryBuilder('s').where('LOWER(s.name) = LOWER(:name) AND s.phone = :phone', { name, phone }).getOne();
    if (found && found.id !== exceptId) throw new ConflictException(`A supplier named "${found.name}" with this phone number already exists.`);
  }
}
