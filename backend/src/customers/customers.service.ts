/**
 * Customers: profile CRUD, deactivate, and receiving payments (udhaar recovery).
 * - Opening balance becomes the first ledger row (never a stored number).
 * - The "Walk-in Customer" is created automatically and can never be edited, deactivated or deleted.
 * - Only roles with the "Set credit limit" permission can set a credit limit or opening balance.
 * - Every change writes an audit row inside the same transaction.
 */
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, OnApplicationBootstrap } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { Customer, CustomerLedgerEntry, CustomerPayment } from './customer.entities';
import { CreateCustomerDto, QueryCustomerLedgerDto, QueryCustomersDto, ReceivePaymentDto, UpdateCustomerDto } from './customers.dto';
import { CustomerLedgerService } from './customer-ledger.service';
import { AuditService } from '../audit/audit.service';
import { diffForAudit } from '../audit/audit.sanitizer';
import { AuthenticatedUser, RequestActor } from '../common/interfaces/authenticated-user';
import { P } from '../common/constants/permissions';
import { round2, todayInShop } from '../common/utils/money';
import { buildMeta } from '../common/utils/paginate';
import { EmailService } from '../email/email.service';
import { NotificationsService } from '../notifications/notifications.service';

const BALANCE_SQL = '(SELECT COALESCE(SUM(l.debit - l.credit), 0) FROM customer_ledger_entries l WHERE l.customer_id = c.id)';

@Injectable()
export class CustomersService implements OnApplicationBootstrap {
  constructor(
    @InjectRepository(Customer) private customers: Repository<Customer>,
    @InjectDataSource() private ds: DataSource,
    private ledger: CustomerLedgerService,
    private audit: AuditService,
    private email: EmailService,
    private notifications: NotificationsService,
  ) {}

  private checkLimit(id: string) {
    this.notifications.dispatch(async () => {
      const customer = await this.customers.findOneByOrFail({ id });
      await this.notifications.notifyIfOverLimit(customer, await this.ledger.balanceOf(this.ds.manager, id));
    });
  }

  // Every start: make sure the Walk-in Customer exists (used by the POS for cash sales)
  async onApplicationBootstrap() {
    await this.ensureWalkIn();
  }

  async ensureWalkIn() {
    if (await this.customers.exists({ where: { isWalkIn: true } })) return;
    await this.customers.save(
      this.customers.create({ code: 'CUST-0000', name: 'Walk-in Customer', customerType: 'retail', creditLimit: 0, isWalkIn: true }),
    );
  }

  // ------------------------------------------------------------ READ
  async findAll(q: QueryCustomersDto) {
    const qb = this.customers.createQueryBuilder('c').orderBy('c.isWalkIn', 'DESC').addOrderBy('c.name', 'ASC').addOrderBy('c.id', 'ASC');
    if (q.customerType) qb.andWhere('c.customerType = :type', { type: q.customerType });
    if (q.status) qb.andWhere('c.isActive = :active', { active: q.status === 'active' });
    if (q.hasBalance) qb.andWhere(`${BALANCE_SQL} > 0`);
    if (q.overLimit) qb.andWhere(`${BALANCE_SQL} > c.creditLimit`);
    if (q.q) qb.andWhere('(c.name ILIKE :q OR c.phone ILIKE :q OR c.email ILIKE :q OR c.code ILIKE :q OR c.city ILIKE :q)', { q: `%${q.q}%` });

    const page = q.page ?? 1;
    const limit = q.limit ?? 10;
    const [rows, total] = await qb.skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items: await this.attachBalances(rows), meta: buildMeta(total, page, limit) };
  }

  // One grouped query gives the balance of every customer on the page
  private async attachBalances(rows: Customer[]) {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const balances: { customer_id: string; balance: string }[] = await this.ds.query(
      'SELECT customer_id, SUM(debit - credit) AS balance FROM customer_ledger_entries WHERE customer_id = ANY($1) GROUP BY customer_id',
      [ids],
    );
    return rows.map((c) => {
      const balance = round2(Number(balances.find((b) => b.customer_id === c.id)?.balance ?? 0));
      return {
        ...c,
        balance,
        availableCredit: round2(Math.max(c.creditLimit - balance, 0)),
        overLimit: balance > c.creditLimit,
      };
    });
  }

  async findOne(id: string) {
    const customer = await this.customers.findOne({ where: { id } });
    if (!customer) throw new NotFoundException('Customer not found.');
    const [withMoney] = await this.attachBalances([customer]);
    const paid = await this.ds.getRepository(CustomerPayment).createQueryBuilder('p')
      .select('COALESCE(SUM(p.amount),0)', 'sum').where('p.customerId = :id', { id }).getRawOne();
    return { ...withMoney, totalPaid: round2(Number(paid.sum)) };
  }

  // Cards on top of the Customers screen
  async stats() {
    const total = await this.customers.count();
    const active = await this.customers.count({ where: { isActive: true } });
    return { total, active, inactive: total - active, ...(await this.ledger.receivableSummary()) };
  }

  // ------------------------------------------------------------ CREATE / UPDATE
  async create(dto: CreateCustomerDto, actor: RequestActor, user: AuthenticatedUser) {
    if (dto.creditLimit || dto.openingBalance) this.assertCanSetCredit(user);
    if (dto.phone) await this.checkPhone(dto.phone);

    const id = await this.ds.transaction(async (em) => {
      const customer = await em.save(
        Customer,
        em.create(Customer, {
          code: await this.nextCode(em), name: dto.name, phone: dto.phone ?? null, email: dto.email ?? null, customerType: dto.customerType as any,
          city: dto.city ?? null, address: dto.address ?? null, notes: dto.notes ?? null, creditLimit: round2(dto.creditLimit ?? 0),
        }),
      );
      // The opening balance is the first ledger row
      const opening = round2(dto.openingBalance ?? 0);
      if (opening > 0) {
        await this.ledger.addEntry(em, {
          customerId: customer.id, type: 'OPENING', debit: opening, description: 'Opening balance brought forward',
          referenceType: 'customer', referenceId: customer.id, entryDate: todayInShop(), actor,
        });
      }
      await this.audit.log(
        {
          actor, action: 'CREATE', entityType: 'customer', entityId: customer.id, entityLabel: `${customer.code} - ${customer.name}`,
          details: { phone: customer.phone, type: customer.customerType, creditLimit: customer.creditLimit, openingBalance: opening },
        },
        em,
      );
      return customer.id;
    });
    this.checkLimit(id);
    return this.findOne(id);
  }

  async update(id: string, dto: UpdateCustomerDto, actor: RequestActor, user: AuthenticatedUser) {
    const customer = await this.getEditable(id);
    if (dto.creditLimit !== undefined && round2(dto.creditLimit) !== customer.creditLimit) this.assertCanSetCredit(user);
    if (dto.phone && dto.phone !== customer.phone) await this.checkPhone(dto.phone, id);

    const fields = ['name', 'phone', 'email', 'customerType', 'city', 'address', 'notes', 'creditLimit'] as const;
    const changes: Record<string, any> = {};
    for (const f of fields) if (dto[f] !== undefined) changes[f] = dto[f];
    const before: Record<string, any> = {};
    Object.keys(changes).forEach((k) => (before[k] = (customer as any)[k]));

    await this.ds.transaction(async (em) => {
      if (Object.keys(changes).length) await em.update(Customer, id, changes);
      await this.audit.log(
        { actor, action: 'UPDATE', entityType: 'customer', entityId: id, entityLabel: `${customer.code} - ${customer.name}`, details: { changes: diffForAudit(before, changes) } },
        em,
      );
    });
    this.checkLimit(id);
    return this.findOne(id);
  }

  async setActive(id: string, isActive: boolean, actor: RequestActor) {
    const customer = await this.getEditable(id);
    if (customer.isActive === isActive) return { id, isActive };
    await this.ds.transaction(async (em) => {
      await em.update(Customer, id, { isActive });
      await this.audit.log({ actor, action: isActive ? 'ACTIVATE' : 'DEACTIVATE', entityType: 'customer', entityId: id, entityLabel: `${customer.code} - ${customer.name}` }, em);
    });
    return { id, isActive };
  }

  // A customer that was never used can be removed. Otherwise it can only be deactivated (history stays).
  // (Module 5 adds sales that point to customers; the database refuses to delete those too.)
  async remove(id: string, actor: RequestActor) {
    const customer = await this.getEditable(id);
    const ledgerRows = await this.ds.getRepository(CustomerLedgerEntry).count({ where: { customerId: id } });
    if (ledgerRows > 0) throw new ConflictException('This customer has ledger entries, so it cannot be deleted. Deactivate it instead.');
    await this.ds.transaction(async (em) => {
      await em.delete(Customer, id);
      await this.audit.log({ actor, action: 'DELETE', entityType: 'customer', entityId: id, entityLabel: `${customer.code} - ${customer.name}` }, em);
    });
    return { id, deleted: true };
  }

  // ------------------------------------------------------------ PAYMENT
  // Receive money from a customer. Rule: the amount cannot be more than he owes (no advances in this version).
  async receivePayment(customerId: string, dto: ReceivePaymentDto, actor: RequestActor) {
    const amount = round2(dto.amount);

    const result = await this.ds.transaction(async (em) => {
      // Lock the customer first, so the balance we check cannot change while we save
      const customer = await em.findOne(Customer, { where: { id: customerId }, lock: { mode: 'pessimistic_write' } });
      if (!customer) throw new NotFoundException('Customer not found.');
      if (customer.isWalkIn) throw new BadRequestException('The Walk-in Customer has no account to receive payments on.');

      const owed = await this.ledger.balanceOf(em, customerId);
      if (owed <= 0) throw new BadRequestException(`${customer.name} does not owe anything right now.`);
      if (amount > owed) throw new BadRequestException(`${customer.name} owes only Rs. ${owed}. The payment cannot be more than that.`);

      const payment = await em.save(
        CustomerPayment,
        em.create(CustomerPayment, {
          customerId, amount, method: dto.method, reference: dto.reference ?? null, paymentDate: dto.paymentDate ?? todayInShop(),
          note: dto.note ?? null, receivedById: actor.id, receivedByUsername: actor.username,
        }),
      );
      const row = await this.ledger.addEntry(em, {
        customerId, type: 'PAYMENT', credit: amount, referenceType: 'customer_payment', referenceId: payment.id,
        description: `Payment received (${dto.method})${dto.reference ? ` ref ${dto.reference}` : ''}${dto.note ? ` - ${dto.note}` : ''}`,
        entryDate: payment.paymentDate, actor,
      });
      await this.audit.log(
        {
          actor, action: 'PAYMENT', entityType: 'customer', entityId: customerId, entityLabel: `${customer.code} - ${customer.name}`,
          details: { amount, method: dto.method, balanceAfter: row.balanceAfter },
        },
        em,
      );
      return { payment, balanceAfter: row.balanceAfter, customerName: customer.name, email: customer.email };
    });
    const emailSent = await this.email.sendPaymentReceipt({ to: result.email, customerName: result.customerName, amount, method: dto.method, reference: dto.reference, balanceAfter: Number(result.balanceAfter), paymentDate: result.payment.paymentDate }).catch(() => false);
    return { payment: result.payment, balanceAfter: result.balanceAfter, emailSent, emailRequested: !!result.email };
  }

  // ------------------------------------------------------------ LEDGER
  async statement(id: string, q: QueryCustomerLedgerDto) {
    const customer = await this.findOne(id);
    return { customer, ...(await this.ledger.statement(id, q)) };
  }

  async exportStatement(id: string, q: QueryCustomerLedgerDto) {
    await this.findOne(id); // 404 if missing
    return this.ledger.exportRows(id, q);
  }

  // ------------------------------------------------------------ helpers
  // The Walk-in Customer is built in and protected
  private async getEditable(id: string) {
    const customer = await this.customers.findOne({ where: { id } });
    if (!customer) throw new NotFoundException('Customer not found.');
    if (customer.isWalkIn) throw new BadRequestException('The Walk-in Customer is built in and cannot be changed.');
    return customer;
  }

  private assertCanSetCredit(user: AuthenticatedUser) {
    if (!user.permissions.includes(P.CUSTOMER_CREDIT)) {
      throw new ForbiddenException('Only a role with the "Set credit limit" permission can set a credit limit or an opening balance.');
    }
  }

  // Same phone number = same customer (the database also has a unique index as a safety net)
  private async checkPhone(phone: string, exceptId?: string) {
    const found = await this.customers.findOne({ where: { phone } });
    if (found && found.id !== exceptId) throw new ConflictException(`A customer with this phone number already exists: ${found.name} (${found.code}).`);
  }

  // CUST-0001, CUST-0002 ... One atomic SQL statement, so two users can never get the same code.
  private async nextCode(em: EntityManager): Promise<string> {
    const rows = await em.query(
      `INSERT INTO document_sequences (sequence_key, last_value) VALUES ('CUST', 1)
       ON CONFLICT (sequence_key) DO UPDATE SET last_value = document_sequences.last_value + 1
       RETURNING last_value`,
    );
    return `CUST-${String(rows[0].last_value).padStart(4, '0')}`;
  }
}
