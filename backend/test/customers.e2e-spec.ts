import { BadRequestException, INestApplication } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/main';
import { RbacBootstrapService } from '../src/rbac/rbac-bootstrap.service';
import { User } from '../src/users/user.entity';
import { Role } from '../src/rbac/role.entity';
import { AuditLog } from '../src/audit/audit-log.entity';
import { Customer, CustomerLedgerEntry } from '../src/customers/customer.entities';
import { CustomersService } from '../src/customers/customers.service';
import { CustomerLedgerService } from '../src/customers/customer-ledger.service';

const PASSWORD = 'Test@12345';

describe('Module 4 - customers and customer ledger', () => {
  let app: INestApplication;
  let ds: DataSource;
  const tokens: Record<string, string> = {};
  const api = () => request(app.getHttpServer());
  const auth = (who: string) => ({ Authorization: `Bearer ${tokens[who]}` });

  // Each test customer gets its own phone number
  let counter = 0;
  const makeCustomer = async (over: Record<string, any> = {}, who = 'owner1') => {
    counter += 1;
    const res = await api().post('/api/customers').set(auth(who)).send({
      name: `Test Customer ${counter}`, phone: `0300-${2000000 + counter}`, customerType: 'workshop', ...over,
    });
    return res;
  };
  const balanceOf = async (id: string) => (await api().get(`/api/customers/${id}`).set(auth('owner1'))).body.balance as number;
  const auditCount = (where: Record<string, any>) => ds.getRepository(AuditLog).count({ where });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication<NestExpressApplication>();
    configureApp(app as NestExpressApplication);
    await app.init();
    ds = app.get(DataSource);
    await ds.synchronize(true);
    await app.get(RbacBootstrapService).sync();
    await app.get(CustomersService).ensureWalkIn();

    const hash = await bcrypt.hash(PASSWORD, 4);
    const roles = Object.fromEntries((await ds.getRepository(Role).find()).map((r) => [r.name, r.id]));
    for (const [username, role] of [['owner1', 'owner'], ['manager1', 'manager'], ['cashier1', 'cashier'], ['stock1', 'inventory']]) {
      await ds.getRepository(User).save(ds.getRepository(User).create({ username, fullName: username, roleId: roles[role], passwordHash: hash, mustChangePassword: false }));
      tokens[username] = (await api().post('/api/auth/login').send({ identifier: username, password: PASSWORD })).body.accessToken;
    }
  });

  afterAll(() => app.close());

  // ------------------------------------------------------------ walk-in
  describe('Walk-in customer', () => {
    let walkInId: string;
    beforeAll(async () => { walkInId = (await ds.getRepository(Customer).findOneByOrFail({ isWalkIn: true })).id; });

    it('exists and is listed first', async () => {
      const res = await api().get('/api/customers').set(auth('owner1')).expect(200);
      expect(res.body.items[0]).toMatchObject({ name: 'Walk-in Customer', isWalkIn: true, creditLimit: 0 });
    });
    it('cannot be edited, deactivated, deleted or given payments (400)', async () => {
      await api().patch(`/api/customers/${walkInId}`).set(auth('owner1')).send({ name: 'Changed' }).expect(400);
      await api().patch(`/api/customers/${walkInId}/deactivate`).set(auth('owner1')).expect(400);
      await api().delete(`/api/customers/${walkInId}`).set(auth('owner1')).expect(400);
      await api().post(`/api/customers/${walkInId}/payments`).set(auth('owner1')).send({ amount: 10, method: 'cash' }).expect(400);
    });
  });

  // ------------------------------------------------------------ create + validation
  describe('Create and validate', () => {
    it('creates a customer with opening balance: code, phone format, ledger row and audit', async () => {
      const res = await makeCustomer({ phone: '+92 300 1234567', creditLimit: 50000, openingBalance: 10000 }).then((r) => { expect(r.status).toBe(201); return r; });
      expect(res.body.code).toMatch(/^CUST-\d{4}$/);
      expect(res.body.phone).toBe('03001234567'); // saved in ONE format
      expect(res.body).toMatchObject({ balance: 10000, availableCredit: 40000, overLimit: false });
      const rows = await ds.getRepository(CustomerLedgerEntry).find({ where: { customerId: res.body.id } });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ entryType: 'OPENING', debit: 10000, credit: 0, balanceAfter: 10000 });
      expect(await auditCount({ action: 'CREATE', entityId: res.body.id })).toBe(1);
    });

    it('rejects invalid input with clear messages (400)', async () => {
      const res = await api().post('/api/customers').set(auth('owner1')).send({ name: 'A', phone: '12345', customerType: 'vip', creditLimit: -5 }).expect(400);
      expect(res.body.details.length).toBeGreaterThanOrEqual(3);
      expect(res.body.details.join(' ')).toContain('Pakistani phone');
    });

    it('rejects unknown fields (mass-assignment protection)', async () => {
      await api().post('/api/customers').set(auth('owner1')).send({ name: 'Hacker', customerType: 'retail', isWalkIn: true }).expect(400);
    });

    it('rejects a duplicate phone even when written differently (409)', async () => {
      await makeCustomer({ phone: '0301-5550001' }).then((r) => expect(r.status).toBe(201));
      const dup = await makeCustomer({ phone: '+92 301 5550001' });
      expect(dup.status).toBe(409);
      expect(dup.body.message).toContain('already exists');
    });

    it('allows many customers without a phone number', async () => {
      await api().post('/api/customers').set(auth('owner1')).send({ name: 'No Phone One', customerType: 'retail' }).expect(201);
      await api().post('/api/customers').set(auth('owner1')).send({ name: 'No Phone Two', customerType: 'retail' }).expect(201);
    });
  });

  // ------------------------------------------------------------ permissions
  describe('Permissions', () => {
    it('inventory staff cannot see customers (403) and no token gives 401', async () => {
      await api().get('/api/customers').set(auth('stock1')).expect(403);
      await api().get('/api/customers').expect(401);
    });

    it('cashier can create a plain customer, but NOT with a credit limit (403, nothing saved)', async () => {
      await makeCustomer({}, 'cashier1').then((r) => expect(r.status).toBe(201));
      const before = await ds.getRepository(Customer).count();
      const denied = await makeCustomer({ creditLimit: 100000 }, 'cashier1');
      expect(denied.status).toBe(403);
      expect(await ds.getRepository(Customer).count()).toBe(before);
      expect(await auditCount({ action: 'CREATE', outcome: 'success', username: 'cashier1' })).toBe(1);
    });

    it('cashier cannot change a credit limit later, manager can', async () => {
      const id = (await makeCustomer({ creditLimit: 1000 })).body.id;
      await api().patch(`/api/customers/${id}`).set(auth('cashier1')).send({ creditLimit: 99999 }).expect(403);
      const ok = await api().patch(`/api/customers/${id}`).set(auth('manager1')).send({ creditLimit: 2500 }).expect(200);
      expect(ok.body.creditLimit).toBe(2500);
    });

    it('cashier can receive a payment but cannot read the ledger (403)', async () => {
      const id = (await makeCustomer({ openingBalance: 500 })).body.id;
      await api().post(`/api/customers/${id}/payments`).set(auth('cashier1')).send({ amount: 100, method: 'cash' }).expect(201);
      await api().get(`/api/customers/${id}/ledger`).set(auth('cashier1')).expect(403);
      await api().get(`/api/customers/${id}/ledger`).set(auth('manager1')).expect(200);
    });
  });

  // ------------------------------------------------------------ update / delete
  describe('Update, deactivate, delete', () => {
    it('updates a customer and logs a before/after diff', async () => {
      const id = (await makeCustomer()).body.id;
      await api().patch(`/api/customers/${id}`).set(auth('owner1')).send({ city: 'Lahore', customerType: 'wholesale' }).expect(200);
      const row = await ds.getRepository(AuditLog).findOneOrFail({ where: { action: 'UPDATE', entityId: id } });
      expect(row.details!.changes.customerType).toEqual({ from: 'workshop', to: 'wholesale' });
    });

    it('deactivates and activates; inactive customers are filtered out', async () => {
      const id = (await makeCustomer({ name: 'Zeta Inactive Garage' })).body.id;
      await api().patch(`/api/customers/${id}/deactivate`).set(auth('owner1')).expect(200);
      const inactive = await api().get('/api/customers?status=inactive&q=Zeta').set(auth('owner1')).expect(200);
      expect(inactive.body.items.map((c: any) => c.id)).toContain(id);
      await api().patch(`/api/customers/${id}/activate`).set(auth('owner1')).expect(200);
    });

    it('deletes an unused customer, but refuses when there is ledger history (409)', async () => {
      const unused = (await makeCustomer()).body.id;
      await api().delete(`/api/customers/${unused}`).set(auth('owner1')).expect(200);
      await api().get(`/api/customers/${unused}`).set(auth('owner1')).expect(404);
      expect(await auditCount({ action: 'DELETE', entityId: unused })).toBe(1);

      const used = (await makeCustomer({ openingBalance: 100 })).body.id;
      await api().delete(`/api/customers/${used}`).set(auth('owner1')).expect(409);
    });
  });

  // ------------------------------------------------------------ payments + ledger
  describe('Payments and ledger', () => {
    it('a payment lowers the balance and adds a PAYMENT ledger row + audit', async () => {
      const id = (await makeCustomer({ openingBalance: 10000 })).body.id;
      const res = await api().post(`/api/customers/${id}/payments`).set(auth('owner1')).send({ amount: 4000, method: 'online', reference: 'TXN-1' }).expect(201);
      expect(res.body.balanceAfter).toBe(6000);
      expect(await balanceOf(id)).toBe(6000);
      const last = await ds.getRepository(CustomerLedgerEntry).findOneOrFail({ where: { customerId: id, entryType: 'PAYMENT' } });
      expect(last).toMatchObject({ credit: 4000, debit: 0, balanceAfter: 6000 });
      expect(await auditCount({ action: 'PAYMENT', entityId: id })).toBe(1);
    });

    it('rejects an overpayment, a payment when nothing is owed, and bad input (400)', async () => {
      const id = (await makeCustomer({ openingBalance: 1000 })).body.id;
      const over = await api().post(`/api/customers/${id}/payments`).set(auth('owner1')).send({ amount: 1500, method: 'cash' }).expect(400);
      expect(over.body.message).toContain('owes only');
      expect(await balanceOf(id)).toBe(1000);
      await api().post(`/api/customers/${id}/payments`).set(auth('owner1')).send({ amount: 0, method: 'cash' }).expect(400);
      await api().post(`/api/customers/${id}/payments`).set(auth('owner1')).send({ amount: 10, method: 'bitcoin' }).expect(400);

      const nothing = (await makeCustomer()).body.id;
      const res = await api().post(`/api/customers/${nothing}/payments`).set(auth('owner1')).send({ amount: 10, method: 'cash' }).expect(400);
      expect(res.body.message).toContain('does not owe');
    });

    it('two payments at the same time can never take the balance below zero (lock)', async () => {
      const id = (await makeCustomer({ openingBalance: 1000 })).body.id;
      const calls = [1, 2].map(() => api().post(`/api/customers/${id}/payments`).set(auth('owner1')).send({ amount: 600, method: 'cash' }));
      const results = await Promise.all(calls);
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect(await balanceOf(id)).toBe(400);
    });

    it('ledger stays correct: every balance_after follows the one before, and the last equals SUM(debit - credit)', async () => {
      const id = (await makeCustomer({ openingBalance: 1000 })).body.id;
      for (const amount of [100, 200, 300]) await api().post(`/api/customers/${id}/payments`).set(auth('owner1')).send({ amount, method: 'cash' }).expect(201);
      const rows = await ds.getRepository(CustomerLedgerEntry).find({ where: { customerId: id }, order: { id: 'ASC' } });
      expect(rows.map((r) => r.balanceAfter)).toEqual([1000, 900, 700, 400]);
      const sum = await ds.query('SELECT SUM(debit - credit) AS bal FROM customer_ledger_entries WHERE customer_id = $1', [id]);
      expect(Number(sum[0].bal)).toBe(400);
      expect(await balanceOf(id)).toBe(400);
    });

    it('statement filters by type and gives period totals; the ledger cannot be edited or deleted (404)', async () => {
      const id = (await makeCustomer({ openingBalance: 800 })).body.id;
      await api().post(`/api/customers/${id}/payments`).set(auth('owner1')).send({ amount: 300, method: 'cash' }).expect(201);
      const res = await api().get(`/api/customers/${id}/ledger?type=PAYMENT`).set(auth('owner1')).expect(200);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.summary).toMatchObject({ totalCredit: 300, totalDebit: 0 });
      const entryId = res.body.items[0].id;
      await api().patch(`/api/customers/${id}/ledger/${entryId}`).set(auth('owner1')).send({ credit: 1 }).expect(404);
      await api().delete(`/api/customers/${id}/ledger/${entryId}`).set(auth('owner1')).expect(404);
    });

    it('CSV export needs both ledger access and data.export', async () => {
      const id = (await makeCustomer({ openingBalance: 100 })).body.id;
      const res = await api().get(`/api/customers/${id}/ledger/export`).set(auth('manager1')).expect(200);
      expect(res.body[0]).toMatchObject({ type: 'OPENING', debit: 100 });
      await api().get(`/api/customers/${id}/ledger/export`).set(auth('cashier1')).expect(403);
    });
  });

  // ------------------------------------------------------------ list filters + stats
  describe('List, filters and stats', () => {
    it('filters by balance, over limit, type and searches by phone / code', async () => {
      const over = (await makeCustomer({ name: 'Over Limit Garage', customerType: 'wholesale', creditLimit: 1000, openingBalance: 5000 })).body;
      const hasBal = await api().get('/api/customers?hasBalance=true&limit=100').set(auth('owner1')).expect(200);
      expect(hasBal.body.items.every((c: any) => c.balance > 0)).toBe(true);
      const overLimit = await api().get('/api/customers?overLimit=true&limit=100').set(auth('owner1')).expect(200);
      expect(overLimit.body.items.map((c: any) => c.id)).toContain(over.id);
      expect(overLimit.body.items.every((c: any) => c.overLimit)).toBe(true);
      const wholesale = await api().get('/api/customers?customerType=wholesale&limit=100').set(auth('owner1')).expect(200);
      expect(wholesale.body.items.every((c: any) => c.customerType === 'wholesale')).toBe(true);
      const byPhone = await api().get(`/api/customers?q=${over.phone.slice(0, 8)}`).set(auth('owner1')).expect(200);
      expect(byPhone.body.items.map((c: any) => c.id)).toContain(over.id);
      const byCode = await api().get(`/api/customers?q=${over.code}`).set(auth('owner1')).expect(200);
      expect(byCode.body.items.map((c: any) => c.id)).toContain(over.id);
    });

    it('stats: total receivable equals the sum of all positive balances', async () => {
      const stats = (await api().get('/api/customers/stats').set(auth('owner1')).expect(200)).body;
      const rows = await ds.query('SELECT SUM(debit - credit) AS bal FROM customer_ledger_entries GROUP BY customer_id HAVING SUM(debit - credit) > 0');
      const expected = rows.reduce((t: number, r: any) => t + Number(r.bal), 0);
      expect(stats.totalReceivable).toBe(Math.round(expected * 100) / 100);
      expect(stats.overLimitCount).toBeGreaterThanOrEqual(1);
      expect(stats.total).toBe(stats.active + stats.inactive);
    });
  });

  // ------------------------------------------------------------ credit-limit rule (used by Module 5)
  describe('Credit limit check (for the POS)', () => {
    const check = (customerId: string, amount: number) => {
      const ledger = app.get(CustomerLedgerService);
      return ds.transaction((em) => ledger.assertCanTakeCredit(em, customerId, amount));
    };

    it('allows a credit sale inside the limit and tells the new balance', async () => {
      const id = (await makeCustomer({ creditLimit: 5000, openingBalance: 1000 })).body.id;
      expect(await check(id, 3000)).toMatchObject({ balanceAfter: 4000, overLimit: false });
    });
    it('refuses a credit sale above the limit (block mode)', async () => {
      const id = (await makeCustomer({ creditLimit: 5000, openingBalance: 1000 })).body.id;
      await expect(check(id, 4500)).rejects.toBeInstanceOf(BadRequestException);
    });
    it('refuses credit for the walk-in customer and for inactive customers', async () => {
      const walkIn = (await ds.getRepository(Customer).findOneByOrFail({ isWalkIn: true })).id;
      await expect(check(walkIn, 10)).rejects.toThrow('Walk-in');
      const id = (await makeCustomer({ creditLimit: 5000 })).body.id;
      await api().patch(`/api/customers/${id}/deactivate`).set(auth('owner1')).expect(200);
      await expect(check(id, 10)).rejects.toThrow('inactive');
    });
  });
});
