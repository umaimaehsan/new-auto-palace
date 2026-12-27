/**
 * Purchases: supplier bills that bring stock IN and increase what we owe the supplier.
 *
 *  draft     -> can be edited or deleted, changes nothing else
 *  posted    -> (one DB transaction) stock goes up, product cost is re-averaged, supplier ledger row,
 *               optional payment row, audit row. A posted purchase is immutable.
 *  cancelled -> a posted purchase is reversed: stock goes back out (only if still on the shelf),
 *               a reversing ledger row is added. Nothing is ever deleted.
 *
 * The client only sends quantities and unit costs. Line totals and the bill total are always worked out here.
 */
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { Purchase, PurchaseItem } from './purchase.entities';
import { CancelPurchaseDto, CreatePurchaseDto, QueryPurchasesDto, UpdatePurchaseDto } from './purchases.dto';
import { removeFromAverageCost, weightedAverageCost } from './costing';
import { Supplier, SupplierPayment } from '../suppliers/supplier.entities';
import { SupplierLedgerService } from '../suppliers/supplier-ledger.service';
import { Product } from '../products/product.entities';
import { StockService } from '../stock/stock.service';
import { AuditService } from '../audit/audit.service';
import { diffForAudit } from '../audit/audit.sanitizer';
import { RequestActor } from '../common/interfaces/authenticated-user';
import { lineTotal, round2, todayInShop } from '../common/utils/money';
import { nextDocumentNumber } from '../common/utils/document-number';
import { buildMeta } from '../common/utils/paginate';

// What is still owed on a bill, and the word shown in the list (only posted bills have a payment status)
function paymentInfo(p: Purchase) {
  if (p.status !== 'posted') return { balanceDue: 0, paymentStatus: null as string | null };
  const balanceDue = round2(Math.max(p.total - p.paidAmount, 0));
  const paymentStatus = balanceDue === 0 ? 'paid' : p.paidAmount <= 0 ? 'unpaid' : 'partial';
  return { balanceDue, paymentStatus };
}

@Injectable()
export class PurchasesService {
  constructor(
    @InjectRepository(Purchase) private purchases: Repository<Purchase>,
    @InjectDataSource() private ds: DataSource,
    private stock: StockService,
    private ledger: SupplierLedgerService,
    private audit: AuditService,
  ) {}

  // ------------------------------------------------------------ READ
  async findAll(q: QueryPurchasesDto) {
    const qb = this.purchases.createQueryBuilder('p').leftJoinAndSelect('p.supplier', 's')
      .orderBy('p.purchaseDate', 'DESC').addOrderBy('p.createdAt', 'DESC');
    if (q.supplierId) qb.andWhere('p.supplierId = :sid', { sid: q.supplierId });
    if (q.status) qb.andWhere('p.status = :status', { status: q.status });
    if (q.from) qb.andWhere('p.purchaseDate >= :from', { from: q.from });
    if (q.to) qb.andWhere('p.purchaseDate <= :to', { to: q.to });
    if (q.q) qb.andWhere('(p.purchaseNumber ILIKE :q OR s.name ILIKE :q OR p.supplierInvoiceNo ILIKE :q)', { q: `%${q.q}%` });
    if (q.payment === 'paid') qb.andWhere("p.status = 'posted' AND p.paidAmount >= p.total");
    if (q.payment === 'unpaid') qb.andWhere("p.status = 'posted' AND p.paidAmount <= 0 AND p.total > 0");
    if (q.payment === 'partial') qb.andWhere("p.status = 'posted' AND p.paidAmount > 0 AND p.paidAmount < p.total");
    if (q.payment === 'due') qb.andWhere("p.status = 'posted' AND p.paidAmount < p.total");

    const page = q.page ?? 1;
    const limit = q.limit ?? 10;
    const [rows, total] = await qb.skip((page - 1) * limit).take(limit).getManyAndCount();

    // One extra query: the items of the rows on this page (for the "Items" column)
    const items = rows.length ? await this.ds.getRepository(PurchaseItem).find({ where: { purchaseId: In(rows.map((r) => r.id)) }, order: { lineNo: 'ASC' } }) : [];
    return {
      items: rows.map((p) => {
        const mine = items.filter((i) => i.purchaseId === p.id);
        const names = mine.slice(0, 2).map((i) => i.productName).join(', ');
        return {
          id: p.id, purchaseNumber: p.purchaseNumber, status: p.status, purchaseDate: p.purchaseDate, supplierInvoiceNo: p.supplierInvoiceNo,
          supplier: { id: p.supplier.id, name: p.supplier.name, city: p.supplier.city },
          total: p.total, paidAmount: p.paidAmount, ...paymentInfo(p),
          itemCount: mine.length, totalQuantity: round2(mine.reduce((s, i) => s + i.quantity, 0)),
          itemsSummary: mine.length > 2 ? `${names} +${mine.length - 2} more` : names,
          createdByUsername: p.createdByUsername, postedAt: p.postedAt,
        };
      }),
      meta: buildMeta(total, page, limit),
    };
  }

  async findOne(id: string) {
    const p = await this.purchases.findOne({ where: { id }, relations: { supplier: true } });
    if (!p) throw new NotFoundException('Purchase not found.');
    const items = await this.ds.getRepository(PurchaseItem).find({ where: { purchaseId: id }, order: { lineNo: 'ASC' }, relations: { product: { unit: true } } });
    const payments = await this.ds.getRepository(SupplierPayment).find({ where: { purchaseId: id }, order: { createdAt: 'ASC' } });
    return {
      id: p.id, purchaseNumber: p.purchaseNumber, status: p.status, purchaseDate: p.purchaseDate, supplierInvoiceNo: p.supplierInvoiceNo,
      supplierId: p.supplierId, supplier: { id: p.supplier.id, name: p.supplier.name, phone: p.supplier.phone, city: p.supplier.city, isActive: p.supplier.isActive },
      subtotal: p.subtotal, discount: p.discount, freight: p.freight, total: p.total, paidAmount: p.paidAmount, paymentMethod: p.paymentMethod,
      ...paymentInfo(p), notes: p.notes,
      createdByUsername: p.createdByUsername, createdAt: p.createdAt, postedAt: p.postedAt,
      cancelledAt: p.cancelledAt, cancelReason: p.cancelReason, cancelledByUsername: p.cancelledByUsername,
      // Only chosen fields of the product are sent - never the product's own (hidden) average cost.
      items: items.map((i) => ({
        id: i.id, productId: i.productId, productName: i.productName, productSku: i.productSku, unit: i.product?.unit?.abbreviation ?? null,
        quantity: i.quantity, unitCost: i.unitCost, lineTotal: i.lineTotal,
      })),
      payments: payments.map((x) => ({ id: x.id, amount: x.amount, method: x.method, reference: x.reference, paymentDate: x.paymentDate, note: x.note, createdByUsername: x.createdByUsername })),
    };
  }

  // Cards on top of the Purchases screen
  async stats() {
    const today = todayInShop();
    const monthStart = `${today.slice(0, 8)}01`;
    const sum = (from: string, to?: string) => {
      const qb = this.purchases.createQueryBuilder('p').select('COALESCE(SUM(p.total),0)', 'sum').addSelect('COUNT(*)', 'count')
        .where("p.status = 'posted' AND p.purchaseDate >= :from", { from });
      if (to) qb.andWhere('p.purchaseDate <= :to', { to });
      return qb.getRawOne();
    };
    const [t, m] = [await sum(today, today), await sum(monthStart)];
    const open = await this.purchases.createQueryBuilder('p').select('COUNT(*)', 'count').addSelect('COALESCE(SUM(p.total - p.paidAmount),0)', 'due')
      .where("p.status = 'posted' AND p.paidAmount < p.total").getRawOne();
    const drafts = await this.purchases.count({ where: { status: 'draft' } });
    return {
      todayTotal: round2(Number(t.sum)), todayCount: Number(t.count), monthTotal: round2(Number(m.sum)), monthCount: Number(m.count),
      openBills: Number(open.count), openBillsDue: round2(Number(open.due)), drafts, ...(await this.ledger.payableSummary()),
    };
  }

  // ------------------------------------------------------------ DRAFT: create / edit / delete
  async create(dto: CreatePurchaseDto, actor: RequestActor) {
    const id = await this.ds.transaction(async (em) => {
      const calc = await this.prepare(em, dto);
      await this.checkDuplicateInvoice(em, dto.supplierId, dto.supplierInvoiceNo);
      const purchase = await em.save(
        Purchase,
        em.create(Purchase, {
          purchaseNumber: await nextDocumentNumber(em, 'PUR'), supplierId: dto.supplierId, supplierInvoiceNo: dto.supplierInvoiceNo || null,
          purchaseDate: dto.purchaseDate ?? todayInShop(), status: 'draft', subtotal: calc.subtotal, discount: calc.discount, freight: calc.freight,
          total: calc.total, paidAmount: calc.paid, paymentMethod: (dto.paymentMethod as any) ?? null, notes: dto.notes ?? null,
          createdById: actor.id, createdByUsername: actor.username,
        }),
      );
      await this.saveLines(em, purchase.id, calc.lines);
      await this.audit.log(
        { actor, action: 'CREATE', entityType: 'purchase', entityId: purchase.id, entityLabel: purchase.purchaseNumber, details: { status: 'draft', supplier: calc.supplier.name, items: calc.lines.length, total: calc.total } },
        em,
      );
      return purchase.id;
    });
    return this.findOne(id);
  }

  async update(id: string, dto: UpdatePurchaseDto, actor: RequestActor) {
    await this.ds.transaction(async (em) => {
      const purchase = await this.lockPurchase(em, id);
      this.mustBeDraft(purchase, 'edited');

      // Fields that were not sent keep their old value
      const oldItems = await em.find(PurchaseItem, { where: { purchaseId: id } });
      const merged: CreatePurchaseDto = {
        supplierId: dto.supplierId ?? purchase.supplierId,
        supplierInvoiceNo: dto.supplierInvoiceNo !== undefined ? dto.supplierInvoiceNo : purchase.supplierInvoiceNo ?? undefined,
        purchaseDate: dto.purchaseDate ?? purchase.purchaseDate,
        items: dto.items ?? oldItems.map((i) => ({ productId: i.productId, quantity: i.quantity, unitCost: i.unitCost })),
        discount: dto.discount ?? purchase.discount,
        freight: dto.freight ?? purchase.freight,
        paidAmount: dto.paidAmount ?? purchase.paidAmount,
        paymentMethod: dto.paymentMethod ?? purchase.paymentMethod ?? undefined,
        notes: dto.notes !== undefined ? dto.notes : purchase.notes ?? undefined,
      };
      const calc = await this.prepare(em, merged);
      await this.checkDuplicateInvoice(em, merged.supplierId, merged.supplierInvoiceNo, id);

      const changes = {
        supplierId: merged.supplierId, supplierInvoiceNo: merged.supplierInvoiceNo || null, purchaseDate: merged.purchaseDate, subtotal: calc.subtotal,
        discount: calc.discount, freight: calc.freight, total: calc.total, paidAmount: calc.paid, paymentMethod: (merged.paymentMethod as any) ?? null, notes: merged.notes ?? null,
      };
      const before: Record<string, any> = {};
      Object.keys(changes).forEach((k) => (before[k] = (purchase as any)[k]));
      await em.update(Purchase, id, changes);
      await em.delete(PurchaseItem, { purchaseId: id });
      await this.saveLines(em, id, calc.lines);

      await this.audit.log(
        { actor, action: 'UPDATE', entityType: 'purchase', entityId: id, entityLabel: purchase.purchaseNumber, details: { changes: diffForAudit(before, changes), items: calc.lines.length } },
        em,
      );
    });
    return this.findOne(id);
  }

  async remove(id: string, actor: RequestActor) {
    await this.ds.transaction(async (em) => {
      const purchase = await this.lockPurchase(em, id);
      this.mustBeDraft(purchase, 'deleted');
      await em.delete(Purchase, id); // items are removed by the database (ON DELETE CASCADE)
      await this.audit.log({ actor, action: 'DELETE', entityType: 'purchase', entityId: id, entityLabel: purchase.purchaseNumber, details: { status: 'draft', total: purchase.total } }, em);
    });
    return { id, deleted: true };
  }

  // ------------------------------------------------------------ POST (receive the goods)
  async post(id: string, actor: RequestActor) {
    await this.ds.transaction(async (em) => {
      const purchase = await this.lockPurchase(em, id);
      if (purchase.status !== 'draft') throw new ConflictException(`This purchase is already ${purchase.status}.`);

      // Check everything again - the draft may be old: a product could have been deactivated since.
      const items = await em.find(PurchaseItem, { where: { purchaseId: id }, order: { lineNo: 'ASC' } });
      if (!items.length) throw new BadRequestException('Add at least one item before posting.');
      const calc = await this.prepare(em, {
        supplierId: purchase.supplierId, discount: purchase.discount, freight: purchase.freight, paidAmount: purchase.paidAmount,
        paymentMethod: purchase.paymentMethod ?? undefined, items: items.map((i) => ({ productId: i.productId, quantity: i.quantity, unitCost: i.unitCost })),
      });
      await this.checkDuplicateInvoice(em, purchase.supplierId, purchase.supplierInvoiceNo, id);
      if (calc.total !== purchase.total) throw new ConflictException('The bill total changed. Open the draft, check it and save again.');

      // Always lock products in the same order (by id) so two purchases posted together cannot block each other forever.
      const ordered = [...items].sort((a, b) => a.productId.localeCompare(b.productId));
      for (const item of ordered) {
        const movement = await this.stock.applyMovement(em, {
          productId: item.productId, type: 'PURCHASE', quantityChange: item.quantity, reason: `Purchase ${purchase.purchaseNumber}`,
          referenceType: 'purchase', referenceId: purchase.id, actor,
        });
        // Weighted-average cost (the cost stays hidden from users without cost.view)
        const product = await em.findOneOrFail(Product, { where: { id: item.productId } });
        const newCost = weightedAverageCost(movement.quantityBefore, product.costPrice, item.quantity, item.unitCost);
        await em.update(Product, item.productId, { costPrice: newCost });
      }

      // Supplier owes more: ledger row for the whole bill
      await this.ledger.addEntry(em, {
        supplierId: purchase.supplierId, type: 'PURCHASE', credit: purchase.total, referenceType: 'purchase', referenceId: purchase.id,
        description: `Purchase ${purchase.purchaseNumber}${purchase.supplierInvoiceNo ? ` (Invoice ${purchase.supplierInvoiceNo})` : ''}`,
        entryDate: purchase.purchaseDate, actor,
      });

      // Paid now? -> a payment record and a ledger row that lowers what we owe
      if (purchase.paidAmount > 0) {
        const payment = await em.save(
          SupplierPayment,
          em.create(SupplierPayment, {
            supplierId: purchase.supplierId, purchaseId: purchase.id, amount: purchase.paidAmount, method: purchase.paymentMethod ?? 'CASH',
            paymentDate: purchase.purchaseDate, note: `Paid at purchase ${purchase.purchaseNumber}`, createdById: actor.id, createdByUsername: actor.username,
          }),
        );
        await this.ledger.addEntry(em, {
          supplierId: purchase.supplierId, type: 'PAYMENT', debit: purchase.paidAmount, referenceType: 'supplier_payment', referenceId: payment.id,
          description: `Paid at purchase ${purchase.purchaseNumber} (${(purchase.paymentMethod ?? 'CASH').toLowerCase()})`, entryDate: purchase.purchaseDate, actor,
        });
      }

      await em.update(Purchase, id, { status: 'posted', postedAt: new Date() });
      await this.audit.log(
        { actor, action: 'POST', entityType: 'purchase', entityId: id, entityLabel: purchase.purchaseNumber, details: { supplier: calc.supplier.name, items: items.length, total: purchase.total, paid: purchase.paidAmount } },
        em,
      );
    });
    return this.findOne(id);
  }

  // ------------------------------------------------------------ CANCEL (reverse a posted purchase)
  async cancel(id: string, dto: CancelPurchaseDto, actor: RequestActor) {
    await this.ds.transaction(async (em) => {
      const purchase = await this.lockPurchase(em, id);
      if (purchase.status !== 'posted') throw new ConflictException('Only a posted purchase can be cancelled.');

      const items = await em.find(PurchaseItem, { where: { purchaseId: id } });
      const ordered = [...items].sort((a, b) => a.productId.localeCompare(b.productId));

      // 1) Stock check first: the goods must still be on the shelf. If some were already sold, we stop here.
      for (const item of ordered) {
        const product = await em.findOneOrFail(Product, { where: { id: item.productId }, lock: { mode: 'pessimistic_write' } });
        if (product.currentStock < item.quantity) {
          throw new BadRequestException(
            `Cannot cancel ${purchase.purchaseNumber}: only ${product.currentStock} of the ${item.quantity} "${product.name}" are still in stock. ` +
              'The rest was sold or adjusted. Record a supplier return instead.',
          );
        }
      }

      // 2) Take the stock out again and undo the average cost
      for (const item of ordered) {
        const movement = await this.stock.applyMovement(em, {
          productId: item.productId, type: 'SUPPLIER_RETURN', quantityChange: -item.quantity,
          reason: `Cancelled purchase ${purchase.purchaseNumber}: ${dto.reason}`, referenceType: 'purchase', referenceId: purchase.id, actor,
        });
        const product = await em.findOneOrFail(Product, { where: { id: item.productId } });
        await em.update(Product, item.productId, { costPrice: removeFromAverageCost(movement.quantityBefore, product.costPrice, item.quantity, item.unitCost) });
      }

      // 3) Reversing ledger row (the original row stays). Money already paid is NOT reversed: it was really
      //    paid, so it now shows as an advance (negative balance) with that supplier.
      await this.ledger.addEntry(em, {
        supplierId: purchase.supplierId, type: 'ADJUSTMENT', debit: purchase.total, referenceType: 'purchase', referenceId: purchase.id,
        description: `Reversal: purchase ${purchase.purchaseNumber} cancelled - ${dto.reason}`, entryDate: todayInShop(), actor,
      });

      await em.update(Purchase, id, { status: 'cancelled', cancelledAt: new Date(), cancelReason: dto.reason, cancelledByUsername: actor.username });
      await this.audit.log(
        { actor, action: 'CANCEL', entityType: 'purchase', entityId: id, entityLabel: purchase.purchaseNumber, details: { reason: dto.reason, total: purchase.total, paid: purchase.paidAmount } },
        em,
      );
    });
    return this.findOne(id);
  }

  // ------------------------------------------------------------ helpers
  // Loads the purchase and locks the row, so posting / cancelling twice at the same time is impossible.
  private async lockPurchase(em: EntityManager, id: string) {
    const purchase = await em.findOne(Purchase, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!purchase) throw new NotFoundException('Purchase not found.');
    return purchase;
  }

  private mustBeDraft(purchase: Purchase, verb: string) {
    if (purchase.status !== 'draft') {
      throw new ConflictException(`A ${purchase.status} purchase cannot be ${verb}. ${purchase.status === 'posted' ? 'Cancel it and enter a new one.' : ''}`.trim());
    }
  }

  // Checks supplier + products and works out every number from the quantities and unit costs.
  private async prepare(em: EntityManager, input: CreatePurchaseDto) {
    const supplier = await em.findOne(Supplier, { where: { id: input.supplierId } });
    if (!supplier) throw new BadRequestException('Selected supplier does not exist.');
    if (!supplier.isActive) throw new BadRequestException(`Supplier "${supplier.name}" is inactive. Activate it first.`);

    const ids = input.items.map((i) => i.productId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException('The same product is added twice. Combine it into one line.');
    const products = await em.find(Product, { where: { id: In(ids) } });

    const lines = input.items.map((item, index) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) throw new BadRequestException('One of the products does not exist.');
      if (!product.isActive) throw new BadRequestException(`Product "${product.name}" is inactive and cannot be purchased.`);
      return {
        lineNo: index + 1, productId: product.id, productName: product.name, productSku: product.sku,
        quantity: item.quantity, unitCost: item.unitCost, lineTotal: lineTotal(item.quantity, item.unitCost),
      };
    });

    const subtotal = round2(lines.reduce((sum, l) => sum + l.lineTotal, 0));
    const discount = round2(input.discount ?? 0);
    const freight = round2(input.freight ?? 0);
    if (discount > subtotal) throw new BadRequestException('Discount cannot be more than the total of the items.');
    const total = round2(subtotal - discount + freight);
    const paid = round2(input.paidAmount ?? 0);
    if (paid > total) throw new BadRequestException('Paid amount cannot be more than the bill total.');
    if (paid > 0 && !input.paymentMethod) throw new BadRequestException('Select how the payment was made (cash, bank, JazzCash or Easypaisa).');
    return { supplier, lines, subtotal, discount, freight, total, paid };
  }

  private async saveLines(em: EntityManager, purchaseId: string, lines: { lineNo: number; productId: string; productName: string; productSku: string; quantity: number; unitCost: number; lineTotal: number }[]) {
    await em.save(PurchaseItem, lines.map((l) => em.create(PurchaseItem, { purchaseId, ...l })));
  }

  // Same supplier + same supplier invoice number twice is almost always a double entry (SRS FR-PUR)
  private async checkDuplicateInvoice(em: EntityManager, supplierId: string, invoiceNo?: string | null, exceptId?: string) {
    if (!invoiceNo) return;
    const found = await em.createQueryBuilder(Purchase, 'p')
      .where("p.supplierId = :supplierId AND LOWER(p.supplierInvoiceNo) = LOWER(:invoiceNo) AND p.status <> 'cancelled'", { supplierId, invoiceNo })
      .getOne();
    if (found && found.id !== exceptId) {
      throw new ConflictException(`Supplier invoice "${invoiceNo}" is already entered for this supplier as ${found.purchaseNumber}.`);
    }
  }
}
