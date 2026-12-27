/**
 * Customer ledger ("khata") - the ONLY place that writes customer ledger rows or works out what a customer owes.
 * - addEntry(): appends one row (never edits or deletes) and stores the running balance.
 * - assertCanTakeCredit(): the credit-limit check. Module 5 (POS) calls it before a credit sale.
 * - statement(): the page of rows shown on the customer's ledger screen.
 * Balance = sum(debit) - sum(credit). Positive = the customer owes us. Negative = he paid in advance.
 * It is the mirror image of SupplierLedgerService from Module 3.
 */
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import { Customer, CustomerLedgerEntry, CustomerLedgerType } from './customer.entities';
import { QueryCustomerLedgerDto } from './customers.dto';
import { RequestActor } from '../common/interfaces/authenticated-user';
import { CREDIT_LIMIT_MODE } from '../common/constants/business-rules';
import { round2 } from '../common/utils/money';
import { buildMeta } from '../common/utils/paginate';

export interface CustomerLedgerInput {
  customerId: string;
  type: CustomerLedgerType;
  debit?: number; // customer owes MORE
  credit?: number; // customer owes LESS
  referenceType?: string;
  referenceId?: string;
  description?: string;
  entryDate: string; // YYYY-MM-DD
  actor: RequestActor;
}

@Injectable()
export class CustomerLedgerService {
  constructor(@InjectRepository(CustomerLedgerEntry) private entries: Repository<CustomerLedgerEntry>) {}

  /** What this customer owes us right now (sum of the ledger). Pass the transaction `em` when inside one. */
  async balanceOf(em: EntityManager, customerId: string): Promise<number> {
    const row = await em
      .createQueryBuilder(CustomerLedgerEntry, 'l')
      .select('COALESCE(SUM(l.debit - l.credit), 0)', 'bal')
      .where('l.customerId = :customerId', { customerId })
      .getRawOne();
    return round2(Number(row.bal));
  }

  /** Adds ONE ledger row. Call it inside the same transaction as the sale / payment it belongs to. */
  async addEntry(em: EntityManager, input: CustomerLedgerInput): Promise<CustomerLedgerEntry> {
    // Lock the customer row: two users writing to the same customer wait for each other,
    // so the running balance stays correct.
    const customer = await em.findOne(Customer, { where: { id: input.customerId }, lock: { mode: 'pessimistic_write' } });
    if (!customer) throw new NotFoundException('Customer not found.');

    const debit = round2(input.debit ?? 0);
    const credit = round2(input.credit ?? 0);
    if (debit < 0 || credit < 0 || (debit > 0 && credit > 0)) throw new Error('A ledger row is either a debit or a credit.');

    const balanceAfter = round2((await this.balanceOf(em, input.customerId)) + debit - credit);
    return em.save(
      CustomerLedgerEntry,
      em.create(CustomerLedgerEntry, {
        customerId: input.customerId,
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

  /**
   * Credit-limit check for a credit (udhaar) sale of `amount` rupees.
   *  - Walk-in customers can never buy on credit.
   *  - If the new balance would be above the credit limit: 'block' mode refuses, 'warn' mode lets it pass.
   * Returns the balance after the sale and whether the limit is exceeded (so the screen can show a warning).
   * Call it inside the sale transaction (the customer row is locked here).
   */
  async assertCanTakeCredit(em: EntityManager, customerId: string, amount: number) {
    const customer = await em.findOne(Customer, { where: { id: customerId }, lock: { mode: 'pessimistic_write' } });
    if (!customer) throw new NotFoundException('Customer not found.');
    if (customer.isWalkIn) throw new BadRequestException('Walk-in customers cannot buy on credit. Select a registered customer.');
    if (!customer.isActive) throw new BadRequestException('This customer is inactive.');

    const balanceAfter = round2((await this.balanceOf(em, customerId)) + amount);
    const overLimit = balanceAfter > customer.creditLimit;
    if (overLimit && CREDIT_LIMIT_MODE === 'block') {
      throw new BadRequestException(
        `Credit limit exceeded: ${customer.name} may owe Rs. ${customer.creditLimit} but would owe Rs. ${balanceAfter}.`,
      );
    }
    return { balanceAfter, overLimit, creditLimit: customer.creditLimit };
  }

  /** Totals for the stat cards: how much customers owe us, and how many are over their limit. */
  async receivableSummary() {
    const rows: { balance: string; credit_limit: string }[] = await this.entries.query(
      `SELECT COALESCE(SUM(l.debit - l.credit), 0) AS balance, c.credit_limit
       FROM customers c LEFT JOIN customer_ledger_entries l ON l.customer_id = c.id
       GROUP BY c.id, c.credit_limit`,
    );
    let totalReceivable = 0;
    let customersWithBalance = 0;
    let overLimitCount = 0;
    for (const r of rows) {
      const balance = Number(r.balance);
      if (balance > 0) {
        totalReceivable += balance;
        customersWithBalance++;
        if (balance > Number(r.credit_limit)) overLimitCount++;
      }
    }
    return { totalReceivable: round2(totalReceivable), customersWithBalance, overLimitCount };
  }

  // ------------------------------------------------------------ statement
  private filtered(customerId: string, q: QueryCustomerLedgerDto): SelectQueryBuilder<CustomerLedgerEntry> {
    const qb = this.entries.createQueryBuilder('l').where('l.customerId = :customerId', { customerId });
    if (q.from) qb.andWhere('l.entryDate >= :from', { from: q.from });
    if (q.to) qb.andWhere('l.entryDate <= :to', { to: q.to });
    if (q.type) qb.andWhere('l.entryType = :type', { type: q.type });
    if (q.q) qb.andWhere('l.description ILIKE :q', { q: `%${q.q}%` });
    return qb;
  }

  async statement(customerId: string, q: QueryCustomerLedgerDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    // Rows are listed in the order they were written, so the running balance always reads correctly.
    const [items, total] = await this.filtered(customerId, q)
      .orderBy('l.id', q.order === 'desc' ? 'DESC' : 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, meta: buildMeta(total, page, limit), summary: await this.periodSummary(customerId, q) };
  }

  // Everything (no paging) for the CSV download
  async exportRows(customerId: string, q: QueryCustomerLedgerDto) {
    const rows = await this.filtered(customerId, q).orderBy('l.id', 'ASC').take(5000).getMany();
    return rows.map((r) => ({
      date: r.entryDate, type: r.entryType, description: r.description ?? '', debit: r.debit, credit: r.credit, balance: r.balanceAfter,
    }));
  }

  // Balance brought forward + totals of the filtered period
  private async periodSummary(customerId: string, q: QueryCustomerLedgerDto) {
    let balanceForward = 0;
    if (q.from) {
      const before = await this.entries
        .createQueryBuilder('l')
        .select('COALESCE(SUM(l.debit - l.credit), 0)', 'bal')
        .where('l.customerId = :customerId AND l.entryDate < :from', { customerId, from: q.from })
        .getRawOne();
      balanceForward = round2(Number(before.bal));
    }
    const totals = await this.filtered(customerId, q)
      .select('COALESCE(SUM(l.debit), 0)', 'debit')
      .addSelect('COALESCE(SUM(l.credit), 0)', 'credit')
      .getRawOne();
    return { balanceForward, totalDebit: round2(Number(totals.debit)), totalCredit: round2(Number(totals.credit)) };
  }
}
