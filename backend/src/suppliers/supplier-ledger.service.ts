/**
 * Supplier ledger ("khata") - the ONLY place that writes ledger rows or works out what we owe.
 * - addEntry(): appends one row (never edits or deletes) and stores the running balance.
 * - statement(): the page of rows shown on the Supplier Ledger screen, with period totals.
 * Balance = sum(credit) - sum(debit). Positive = we owe the supplier. Negative = we paid in advance.
 */
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import { LedgerType, Supplier, SupplierLedgerEntry } from './supplier.entities';
import { QueryLedgerDto } from './suppliers.dto';
import { RequestActor } from '../common/interfaces/authenticated-user';
import { round2 } from '../common/utils/money';
import { buildMeta } from '../common/utils/paginate';

export interface LedgerInput {
  supplierId: string;
  type: LedgerType;
  debit?: number; // we owe less
  credit?: number; // we owe more
  referenceType?: string;
  referenceId?: string;
  description?: string;
  entryDate: string; // YYYY-MM-DD
  actor: RequestActor;
}

@Injectable()
export class SupplierLedgerService {
  constructor(@InjectRepository(SupplierLedgerEntry) private entries: Repository<SupplierLedgerEntry>) {}

  /** What we owe this supplier right now (sum of the ledger). Pass the transaction `em` when inside one. */
  async balanceOf(em: EntityManager, supplierId: string): Promise<number> {
    const row = await em
      .createQueryBuilder(SupplierLedgerEntry, 'l')
      .select('COALESCE(SUM(l.credit - l.debit), 0)', 'bal')
      .where('l.supplierId = :supplierId', { supplierId })
      .getRawOne();
    return round2(Number(row.bal));
  }

  /** Adds ONE ledger row. Call it inside the same transaction as the purchase / payment it belongs to. */
  async addEntry(em: EntityManager, input: LedgerInput): Promise<SupplierLedgerEntry> {
    // Lock the supplier row: two users writing to the same supplier wait for each other,
    // so the running balance stays correct.
    const supplier = await em.findOne(Supplier, { where: { id: input.supplierId }, lock: { mode: 'pessimistic_write' } });
    if (!supplier) throw new NotFoundException('Supplier not found.');

    const debit = round2(input.debit ?? 0);
    const credit = round2(input.credit ?? 0);
    if (debit < 0 || credit < 0 || (debit > 0 && credit > 0)) throw new Error('A ledger row is either a debit or a credit.');

    const balanceAfter = round2((await this.balanceOf(em, input.supplierId)) + credit - debit);
    return em.save(
      SupplierLedgerEntry,
      em.create(SupplierLedgerEntry, {
        supplierId: input.supplierId,
        entryType: input.type,
        debit,
        credit,
        balanceAfter,
        referenceType: input.referenceType ?? null,
        referenceId: input.referenceId ?? null,
        description: input.description ?? null,
        entryDate: input.entryDate,
        createdById: input.actor.id,
        createdByUsername: input.actor.username,
      }),
    );
  }

  /** Total we owe all suppliers (only suppliers with a positive balance) - used by the stat cards. */
  async payableSummary() {
    const rows: { balance: string }[] = await this.entries.query(
      `SELECT SUM(credit - debit) AS balance FROM supplier_ledger_entries GROUP BY supplier_id HAVING SUM(credit - debit) <> 0`,
    );
    let totalPayable = 0;
    let suppliersWithPayable = 0;
    let totalAdvance = 0;
    for (const r of rows) {
      const b = Number(r.balance);
      if (b > 0) { totalPayable += b; suppliersWithPayable++; } else totalAdvance += -b;
    }
    return { totalPayable: round2(totalPayable), suppliersWithPayable, totalAdvance: round2(totalAdvance) };
  }

  // ------------------------------------------------------------ statement
  private filtered(supplierId: string, q: QueryLedgerDto): SelectQueryBuilder<SupplierLedgerEntry> {
    const qb = this.entries.createQueryBuilder('l').where('l.supplierId = :supplierId', { supplierId });
    if (q.from) qb.andWhere('l.entryDate >= :from', { from: q.from });
    if (q.to) qb.andWhere('l.entryDate <= :to', { to: q.to });
    if (q.type) qb.andWhere('l.entryType = :type', { type: q.type });
    if (q.q) qb.andWhere('l.description ILIKE :q', { q: `%${q.q}%` });
    return qb;
  }

  async statement(supplierId: string, q: QueryLedgerDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    // Rows are listed in the order they were written, so the running balance always reads correctly.
    const [items, total] = await this.filtered(supplierId, q).orderBy('l.id', q.order === 'desc' ? 'DESC' : 'ASC').skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items, meta: buildMeta(total, page, limit), summary: await this.periodSummary(supplierId, q) };
  }

  // One ordered query for all matching entries. Include the original bill or
  // payment reference even when it was missing from the ledger description.
  async report(supplierId: string, q: QueryLedgerDto) {
    const items = await this.filtered(supplierId, q)
      .leftJoin('supplier_payments', 'sp', "sp.supplier_id = l.supplier_id AND l.reference_type = 'supplier_payment' AND sp.id::text = l.reference_id")
      .leftJoin('purchases', 'p', "p.supplier_id = l.supplier_id AND ((l.reference_type = 'purchase' AND p.id::text = l.reference_id) OR p.id = sp.purchase_id)")
      .select(['l.id AS id', `TO_CHAR(l.entry_date, 'YYYY-MM-DD') AS "entryDate"`, 'l.entry_type AS "entryType"', 'l.description AS description',
        'l.debit AS debit', 'l.credit AS credit', 'l.balance_after AS "balanceAfter"', 'l.reference_id AS "referenceId"',
        'l.reference_type AS "referenceType"', 'l.created_by_username AS "createdByUsername"', 'l.created_at AS "createdAt"',
        'sp.method AS method', 'sp.reference AS "paymentReference"', 'sp.note AS note',
        'p.purchase_number AS "purchaseNumber"', 'p.supplier_invoice_no AS "invoiceNumber"'])
      .orderBy('l.id', q.order === 'desc' ? 'DESC' : 'ASC').getRawMany();
    return { items: items.map(r => ({ ...r, debit: Number(r.debit), credit: Number(r.credit), balanceAfter: Number(r.balanceAfter) })),
      summary: await this.periodSummary(supplierId, q) };
  }

  // Balance brought forward + totals of the filtered period
  private async periodSummary(supplierId: string, q: QueryLedgerDto) {
    let balanceForward = 0;
    if (q.from) {
      const before = await this.entries
        .createQueryBuilder('l')
        .select('COALESCE(SUM(l.credit - l.debit), 0)', 'bal')
        .where('l.supplierId = :supplierId AND l.entryDate < :from', { supplierId, from: q.from })
        .getRawOne();
      balanceForward = round2(Number(before.bal));
    }
    const totals = await this.filtered(supplierId, q)
      .select('COALESCE(SUM(l.debit), 0)', 'debit')
      .addSelect('COALESCE(SUM(l.credit), 0)', 'credit')
      .getRawOne();
    const end = this.entries.createQueryBuilder('l').where('l.supplierId = :supplierId', { supplierId });
    if (q.to) end.andWhere('l.entryDate <= :to', { to: q.to });
    const closing = await end.select('COALESCE(SUM(l.credit - l.debit), 0)', 'balance').getRawOne();
    return { balanceForward, balanceAtEnd: round2(Number(closing.balance)), totalDebit: round2(Number(totals.debit)), totalCredit: round2(Number(totals.credit)) };
  }
}
