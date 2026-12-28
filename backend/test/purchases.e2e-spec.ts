import { INestApplication } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/main';
import { RbacBootstrapService } from '../src/rbac/rbac-bootstrap.service';
import { CatalogService } from '../src/catalog/catalog.service';
import { User } from '../src/users/user.entity';
import { Role } from '../src/rbac/role.entity';
import { AuditLog } from '../src/audit/audit-log.entity';
import { Product } from '../src/products/product.entities';
import { StockMovement } from '../src/stock/stock-movement.entity';
import { Supplier, SupplierLedgerEntry, SupplierPayment } from '../src/suppliers/supplier.entities';
import { Purchase } from '../src/purchases/purchase.entities';
import { SupplierLedgerService } from '../src/suppliers/supplier-ledger.service';

const PASSWORD = 'Test@12345';

describe('Module 3 - suppliers, purchases, supplier ledger', () => {
  let app: INestApplication;
  let ds: DataSource;
  let lookups: any;
  const tokens: Record<string, string> = {};
  const api = () => request(app.getHttpServer());
  const auth = (who: string) => ({ Authorization: `Bearer ${tokens[who]}` });

  // Helpers that create test data through the real API
  let skuCounter = 0;
  const makeProduct = async (cost: number, stock: number) => {
    skuCounter += 1;
    const res = await api().post('/api/products').set(auth('owner1')).send({
      name: `Part ${skuCounter}`, sku: `M3-${skuCounter}`, categoryId: lookups.categories[0].id, unitId: lookups.units[0].id,
      quality: 'OEM', salePrice: 1000, costPrice: cost, openingStock: stock,
    }).expect(201);
    return res.body.id as string;
  };
  const makeSupplier = async (over: Record<string, any> = {}) => {
    skuCounter += 1;
    const res = await api().post('/api/suppliers').set(auth('owner1')).send({ name: `Supplier ${skuCounter}`, phone: `0300-${1000000 + skuCounter}`, ...over }).expect(201);
    return res.body.id as string;
  };
  const draft = (supplierId: string, items: any[], over: Record<string, any> = {}) =>
    api().post('/api/purchases').set(auth('manager1')).send({ supplierId, items, ...over });
  const stockOf = async (id: string) => (await ds.getRepository(Product).findOneByOrFail({ id })).currentStock;
  const costOf = async (id: string) => (await ds.getRepository(Product).findOneByOrFail({ id })).costPrice;
  const balanceOf = async (supplierId: string) => (await api().get(`/api/suppliers/${supplierId}`).set(auth('owner1'))).body.balance as number;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication<NestExpressApplication>();
    configureApp(app as NestExpressApplication);
    await app.init();
    ds = app.get(DataSource);
    await ds.synchronize(true);
    await app.get(RbacBootstrapService).sync();
    await app.get(CatalogService).onApplicationBootstrap();

    const hash = await bcrypt.hash(PASSWORD, 4);
    const roles = Object.fromEntries((await ds.getRepository(Role).find()).map((r) => [r.name, r.id]));
    for (const [username, role] of [['owner1', 'owner'], ['manager1', 'manager'], ['cashier1', 'cashier'], ['stock1', 'inventory']]) {
      await ds.getRepository(User).save(ds.getRepository(User).create({ username, fullName: username, roleId: roles[role], passwordHash: hash, mustChangePassword: false }));
      tokens[username] = (await api().post('/api/auth/login').send({ identifier: username, password: PASSWORD })).body.accessToken;
    }
    lookups = (await api().get('/api/catalog').set(auth('owner1'))).body;
  });

  afterAll(() => app.close());

  // ---------------------------------------------------------------- suppliers
  describe('Suppliers', () => {
    let id: string;

    it('rejects invalid input (400) and saves nothing', async () => {
      const res = await api().post('/api/suppliers').set(auth('owner1')).send({ name: 'A', phone: 'abc', openingBalance: -5 }).expect(400);
      expect(res.body.details.length).toBeGreaterThanOrEqual(3);
      expect(await ds.getRepository(Supplier).count()).toBe(0);
    });

    it('creates a supplier with an opening balance: ledger row + audit entry', async () => {
      const res = await api().post('/api/suppliers').set(auth('owner1')).send({ name: 'Plaza Auto Parts', phone: '0321-8245670', city: 'Karachi', openingBalance: 5000 }).expect(201);
      id = res.body.id;
      expect(res.body.balance).toBe(5000);
      const rows = await ds.getRepository(SupplierLedgerEntry).find({ where: { supplierId: id } });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ entryType: 'OPENING', credit: 5000, debit: 0, balanceAfter: 5000 });
      expect(await ds.getRepository(AuditLog).count({ where: { action: 'CREATE', entityType: 'supplier', entityId: id } })).toBe(1);
    });

    it('rejects a duplicate name + phone (409), even in different letter case', async () => {
      await api().post('/api/suppliers').set(auth('owner1')).send({ name: 'plaza auto parts', phone: '0321-8245670' }).expect(409);
      expect(await ds.getRepository(Supplier).count()).toBe(1);
    });

    it('updates a supplier and logs a before/after diff', async () => {
      await api().patch(`/api/suppliers/${id}`).set(auth('owner1')).send({ city: 'Lahore' }).expect(200);
      const log = await ds.getRepository(AuditLog).findOneByOrFail({ action: 'UPDATE', entityType: 'supplier', entityId: id });
      expect(log.details).toMatchObject({ changes: { city: { from: 'Karachi', to: 'Lahore' } } });
    });

    it('does not accept an opening balance change on update (ledger rows are never edited)', async () => {
      await api().patch(`/api/suppliers/${id}`).set(auth('owner1')).send({ openingBalance: 1 }).expect(400);
    });

    it('searches and filters the list', async () => {
      await makeSupplier({ name: 'Zero Balance Traders' });
      const byName = await api().get('/api/suppliers?q=plaza').set(auth('owner1')).expect(200);
      expect(byName.body.items.map((s: any) => s.id)).toEqual([id]);
      const owing = await api().get('/api/suppliers?hasBalance=true').set(auth('owner1')).expect(200);
      expect(owing.body.items.map((s: any) => s.id)).toEqual([id]);
    });

    it('cashier gets 403 on every supplier route', async () => {
      await api().get('/api/suppliers').set(auth('cashier1')).expect(403);
      await api().post('/api/suppliers').set(auth('cashier1')).send({ name: 'Nope Traders', phone: '0300-1111111' }).expect(403);
      await api().get(`/api/suppliers/${id}/ledger`).set(auth('cashier1')).expect(403);
      await api().post(`/api/suppliers/${id}/payments`).set(auth('cashier1')).send({ amount: 10, method: 'CASH' }).expect(403);
      expect(await ds.getRepository(Supplier).count({ where: { name: 'Nope Traders' } })).toBe(0);
    });

    it('requires a token (401)', async () => {
      await api().get('/api/suppliers').expect(401);
    });

    it('a supplier that was never used can be deleted; one with a ledger cannot (409), only deactivated', async () => {
      const unused = await makeSupplier();
      await api().delete(`/api/suppliers/${unused}`).set(auth('owner1')).expect(200);
      expect(await ds.getRepository(Supplier).count({ where: { id: unused } })).toBe(0);
      await api().delete(`/api/suppliers/${id}`).set(auth('owner1')).expect(409);
      await api().patch(`/api/suppliers/${id}/deactivate`).set(auth('owner1')).expect(200);
      await api().patch(`/api/suppliers/${id}/activate`).set(auth('owner1')).expect(200);
    });

    it('ledger rows cannot be edited or deleted through the API', async () => {
      const row = await ds.getRepository(SupplierLedgerEntry).findOneByOrFail({ supplierId: id });
      await api().patch(`/api/suppliers/${id}/ledger/${row.id}`).set(auth('owner1')).send({ credit: 1 }).expect(404);
      await api().delete(`/api/suppliers/${id}/ledger/${row.id}`).set(auth('owner1')).expect(404);
    });
  });

  // ---------------------------------------------------------------- purchases
  describe('Purchase workflow: draft -> post -> pay -> cancel', () => {
    let supplierId: string;
    let productA: string;
    let productB: string;
    let purchaseId: string;

    beforeAll(async () => {
      supplierId = await makeSupplier({ openingBalance: 5000 });
      productA = await makeProduct(100, 10); // 10 pcs on the shelf, average cost Rs. 100
      productB = await makeProduct(0, 0); // nothing on the shelf, no cost yet
    });

    it('validates a purchase (400): no items, bad quantity, negative cost, unknown supplier', async () => {
      await draft(supplierId, []).expect(400);
      await draft(supplierId, [{ productId: productA, quantity: 0, unitCost: 10 }]).expect(400);
      await draft(supplierId, [{ productId: productA, quantity: 1, unitCost: -1 }]).expect(400);
      await draft('00000000-0000-4000-8000-000000000000', [{ productId: productA, quantity: 1, unitCost: 10 }]).expect(400);
      await draft(supplierId, [{ productId: productA, quantity: 1, unitCost: 10 }], { discount: 50 }).expect(400); // discount > items total
      await draft(supplierId, [{ productId: productA, quantity: 1, unitCost: 10 }], { paidAmount: 50, paymentMethod: 'CASH' }).expect(400); // paid > total
      await draft(supplierId, [{ productId: productA, quantity: 1, unitCost: 10 }, { productId: productA, quantity: 2, unitCost: 10 }]).expect(400); // same product twice
      expect(await ds.getRepository(Purchase).count()).toBe(0);
    });

    it('cashier cannot create a purchase (403) and nothing is saved', async () => {
      await api().post('/api/purchases').set(auth('cashier1')).send({ supplierId, items: [{ productId: productA, quantity: 1, unitCost: 10 }] }).expect(403);
      await api().get('/api/purchases').set(auth('cashier1')).expect(403);
      expect(await ds.getRepository(Purchase).count()).toBe(0);
      expect(await ds.getRepository(AuditLog).count({ where: { entityType: 'purchase', outcome: 'success' } })).toBe(0);
    });

    it('server works out the totals itself and creates a draft with number PUR-<year>-0001', async () => {
      const res = await draft(
        supplierId,
        [{ productId: productA, quantity: 10, unitCost: 120 }, { productId: productB, quantity: 5, unitCost: 200 }],
        { discount: 200, freight: 100, paidAmount: 600, paymentMethod: 'CASH', supplierInvoiceNo: 'INV-77', total: 1 }, // 'total' from the client is not accepted
      );
      expect(res.status).toBe(400); // forbidNonWhitelisted rejects a client-sent total
      const ok = await draft(
        supplierId,
        [{ productId: productA, quantity: 10, unitCost: 120 }, { productId: productB, quantity: 5, unitCost: 200 }],
        { discount: 200, freight: 100, paidAmount: 600, paymentMethod: 'CASH', supplierInvoiceNo: 'INV-77' },
      ).expect(201);
      purchaseId = ok.body.id;
      expect(ok.body.purchaseNumber).toMatch(new RegExp(`^PUR-${new Date().getFullYear()}-0001$`));
      expect(ok.body).toMatchObject({ status: 'draft', subtotal: 2200, discount: 200, freight: 100, total: 2100, paidAmount: 600 });
      // A draft changes nothing yet
      expect(await stockOf(productA)).toBe(10);
      expect(await balanceOf(supplierId)).toBe(5000);
    });

    it('rejects the same supplier invoice number twice (409)', async () => {
      await draft(supplierId, [{ productId: productA, quantity: 1, unitCost: 10 }], { supplierInvoiceNo: 'inv-77' }).expect(409);
    });

    it('a draft can be edited', async () => {
      const res = await api().patch(`/api/purchases/${purchaseId}`).set(auth('manager1')).send({ notes: 'Edited note' }).expect(200);
      expect(res.body.notes).toBe('Edited note');
      expect(res.body.total).toBe(2100);
    });

    it('two drafts saved at the same moment get different numbers', async () => {
      const item = [{ productId: productA, quantity: 1, unitCost: 10 }];
      const [a, b] = await Promise.all([draft(supplierId, item), draft(supplierId, item)]);
      expect(a.status).toBe(201);
      expect(b.status).toBe(201);
      expect(a.body.purchaseNumber).not.toBe(b.body.purchaseNumber);
      await api().delete(`/api/purchases/${a.body.id}`).set(auth('manager1')).expect(200);
      await api().delete(`/api/purchases/${b.body.id}`).set(auth('manager1')).expect(200);
    });

    it('posting is atomic: if the last step fails, stock, ledger and status are all rolled back', async () => {
      const ledger = app.get(SupplierLedgerService);
      const spy = jest.spyOn(ledger, 'addEntry').mockRejectedValueOnce(new Error('simulated crash'));
      await api().post(`/api/purchases/${purchaseId}/post`).set(auth('manager1')).expect(500);
      spy.mockRestore();
      expect(await stockOf(productA)).toBe(10);
      expect(await stockOf(productB)).toBe(0);
      expect(await ds.getRepository(StockMovement).count({ where: { referenceId: purchaseId } })).toBe(0);
      expect(await ds.getRepository(Purchase).findOneByOrFail({ id: purchaseId })).toMatchObject({ status: 'draft' });
      expect(await ds.getRepository(AuditLog).count({ where: { action: 'POST', entityId: purchaseId } })).toBe(0);
      expect(await balanceOf(supplierId)).toBe(5000);
    });

    it('posting with an inactive product is rejected (400) and nothing changes', async () => {
      await api().delete(`/api/products/${productB}`).set(auth('owner1')).expect(200); // deactivate
      const res = await api().post(`/api/purchases/${purchaseId}/post`).set(auth('manager1')).expect(400);
      expect(res.body.message).toMatch(/inactive/i);
      expect(await stockOf(productA)).toBe(10);
      expect(await ds.getRepository(StockMovement).count({ where: { referenceId: purchaseId } })).toBe(0);
      await api().patch(`/api/products/${productB}/activate`).set(auth('owner1')).expect(200);
    });

    it('POSTING: stock goes up, movements, ledger rows, payment and audit entry are all created', async () => {
      const res = await api().post(`/api/purchases/${purchaseId}/post`).set(auth('manager1')).expect(200);
      expect(res.body).toMatchObject({ status: 'posted', paidAmount: 600, balanceDue: 1500, paymentStatus: 'partial' });

      expect(await stockOf(productA)).toBe(20);
      expect(await stockOf(productB)).toBe(5);
      const moves = await ds.getRepository(StockMovement).find({ where: { referenceId: purchaseId } });
      expect(moves).toHaveLength(2);
      expect(moves.every((m) => m.movementType === 'PURCHASE' && m.referenceType === 'purchase')).toBe(true);
      expect(moves.find((m) => m.productId === productA)).toMatchObject({ quantityBefore: 10, quantityChange: 10, quantityAfter: 20 });

      // Ledger: opening 5000 -> purchase +2100 = 7100 -> payment -600 = 6500
      const rows = await ds.getRepository(SupplierLedgerEntry).find({ where: { supplierId }, order: { id: 'ASC' } });
      expect(rows.map((r) => [r.entryType, r.debit, r.credit, r.balanceAfter])).toEqual([
        ['OPENING', 0, 5000, 5000], ['PURCHASE', 0, 2100, 7100], ['PAYMENT', 600, 0, 6500],
      ]);
      expect(await balanceOf(supplierId)).toBe(6500);
      expect(await ds.getRepository(SupplierPayment).count({ where: { purchaseId } })).toBe(1);
      expect(await ds.getRepository(AuditLog).count({ where: { action: 'POST', entityType: 'purchase', entityId: purchaseId } })).toBe(1);
    });

    it('WEIGHTED AVERAGE COST: 10 pcs @ Rs.100 + 10 pcs @ Rs.120 = Rs.110; first purchase sets the cost', async () => {
      // (10 * 100 + 10 * 120) / (10 + 10) = 110
      expect(await costOf(productA)).toBe(110);
      // Product B had no stock and no cost, so the purchase cost becomes the cost
      expect(await costOf(productB)).toBe(200);
    });

    it('a posted purchase cannot be edited or deleted (409), and cannot be posted twice', async () => {
      await api().patch(`/api/purchases/${purchaseId}`).set(auth('manager1')).send({ notes: 'sneaky' }).expect(409);
      await api().delete(`/api/purchases/${purchaseId}`).set(auth('manager1')).expect(409);
      await api().post(`/api/purchases/${purchaseId}/post`).set(auth('manager1')).expect(409);
      expect(await stockOf(productA)).toBe(20);
    });

    it('purchase cost is visible on the purchase screen, but the product cost stays hidden without cost.view', async () => {
      const bill = await api().get(`/api/purchases/${purchaseId}`).set(auth('manager1')).expect(200);
      expect(bill.body.items[0].unitCost).toBeGreaterThan(0);
      expect(JSON.stringify(bill.body)).not.toContain('costPrice'); // the product's own cost is never sent here
      const product = await api().get(`/api/products/${productA}`).set(auth('manager1')).expect(200);
      expect(product.body).not.toHaveProperty('costPrice');
      const list = await api().get('/api/products').set(auth('manager1')).expect(200);
      expect(JSON.stringify(list.body)).not.toContain('costPrice');
      const owner = await api().get(`/api/products/${productA}`).set(auth('owner1')).expect(200);
      expect(owner.body.costPrice).toBe(110);
    });

    it('PAYMENT reduces the balance: unlinked and linked to the bill', async () => {
      const first = await api().post(`/api/suppliers/${supplierId}/payments`).set(auth('manager1')).send({ amount: 1000, method: 'BANK', reference: 'TXN-1' }).expect(201);
      expect(first.body.balanceAfter).toBe(5500);
      const linked = await api().post(`/api/suppliers/${supplierId}/payments`).set(auth('manager1')).send({ amount: 400, method: 'JAZZCASH', purchaseId }).expect(201);
      expect(linked.body.balanceAfter).toBe(5100);
      const bill = await api().get(`/api/purchases/${purchaseId}`).set(auth('manager1')).expect(200);
      expect(bill.body).toMatchObject({ paidAmount: 1000, balanceDue: 1100 });
      expect(bill.body.payments).toHaveLength(2); // the one paid at posting + this one
      expect(await ds.getRepository(AuditLog).count({ where: { action: 'PAYMENT', entityId: supplierId } })).toBe(2);
    });

    it('rejects a bad payment (400): zero, unknown method, more than the bill still owes', async () => {
      const pay = (body: any) => api().post(`/api/suppliers/${supplierId}/payments`).set(auth('manager1')).send(body);
      await pay({ amount: 0, method: 'CASH' }).expect(400);
      await pay({ amount: 10, method: 'CHEQUE' }).expect(400);
      const res = await pay({ amount: 5000, method: 'CASH', purchaseId }).expect(400);
      expect(res.body.message).toMatch(/left to pay/i);
      expect(await balanceOf(supplierId)).toBe(5100);
    });

    it('paying more than we owe is allowed as an advance (negative balance)', async () => {
      const res = await api().post(`/api/suppliers/${supplierId}/payments`).set(auth('manager1')).send({ amount: 6000, method: 'CASH' }).expect(201);
      expect(res.body).toMatchObject({ balanceAfter: -900, advance: true });
    });

    it('the statement shows running balances, supports a date filter and a CSV export', async () => {
      const res = await api().get(`/api/suppliers/${supplierId}/ledger`).set(auth('manager1')).expect(200);
      const balances = res.body.items.map((r: any) => r.balanceAfter);
      expect(balances[0]).toBe(5000);
      expect(balances[balances.length - 1]).toBe(-900);
      expect(res.body.supplier.balance).toBe(-900);
      const future = await api().get(`/api/suppliers/${supplierId}/ledger?from=2999-01-01`).set(auth('manager1')).expect(200);
      expect(future.body.items).toHaveLength(0);
      expect(future.body.summary.balanceForward).toBe(-900);
      const csv = await api().get(`/api/suppliers/${supplierId}/ledger/export`).set(auth('manager1')).expect(200);
      expect(csv.body.length).toBe(res.body.items.length);
      const full = await api().get(`/api/suppliers/${supplierId}/ledger/statement?limit=1`).set(auth('manager1')).expect(200);
      expect(full.body.items).toHaveLength(res.body.items.length);
      expect(full.body.summary.balanceAtEnd).toBe(-900);
      expect(full.body.items.map((row: any) => row.entryDate)).toEqual(res.body.items.map((row: any) => row.entryDate));
      expect(csv.body[0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(csv.body.some((row: any) => row.supplierInvoice && row.bill)).toBe(true);
      expect(csv.body.some((row: any) => row.method === 'CASH')).toBe(true);
      expect(csv.body.at(-1).balance).toBe(-900);
    });

    it('lists purchases with search and filters, and shows the stat cards', async () => {
      const byNumber = await api().get('/api/purchases?q=PUR-').set(auth('manager1')).expect(200);
      expect(byNumber.body.items.length).toBeGreaterThan(0);
      const byInvoice = await api().get('/api/purchases?q=inv-77').set(auth('manager1')).expect(200);
      expect(byInvoice.body.items.map((p: any) => p.id)).toEqual([purchaseId]);
      const wrongStatus = await api().get(`/api/purchases?supplierId=${supplierId}&status=cancelled`).set(auth('manager1')).expect(200);
      expect(wrongStatus.body.items).toHaveLength(0);
      const dates = await api().get('/api/purchases?from=2999-01-01&to=2999-12-31').set(auth('manager1')).expect(200);
      expect(dates.body.items).toHaveLength(0);
      const stats = await api().get('/api/purchases/stats').set(auth('manager1')).expect(200);
      expect(stats.body.todayTotal).toBeGreaterThanOrEqual(2100);
    });

    it('CANCEL needs the purchase.cancel permission (manager gets 403) and a reason (400)', async () => {
      await api().post(`/api/purchases/${purchaseId}/cancel`).set(auth('manager1')).send({ reason: 'wrong bill entered' }).expect(403);
      await api().post(`/api/purchases/${purchaseId}/cancel`).set(auth('owner1')).send({}).expect(400);
      await api().post(`/api/purchases/${purchaseId}/cancel`).set(auth('owner1')).send({ reason: 'abc' }).expect(400);
      expect((await ds.getRepository(Purchase).findOneByOrFail({ id: purchaseId })).status).toBe('posted');
    });

    it('CANCEL is blocked when part of the stock was already used up', async () => {
      // Product B: 5 pcs came in with this purchase, then 3 leave the shelf (sold / lost) -> only 2 are left
      await api().post('/api/stock/adjustments').set(auth('owner1')).send({ productId: productB, mode: 'decrease', quantity: 3, reasonCode: 'LOSS' }).expect(201);
      const res = await api().post(`/api/purchases/${purchaseId}/cancel`).set(auth('owner1')).send({ reason: 'supplier sent wrong parts' }).expect(400);
      expect(res.body.message).toMatch(/only 2 of the 5/);
      // nothing was changed
      expect(await stockOf(productA)).toBe(20);
      expect(await stockOf(productB)).toBe(2);
      expect((await ds.getRepository(Purchase).findOneByOrFail({ id: purchaseId })).status).toBe('posted');
      expect(await ds.getRepository(AuditLog).count({ where: { action: 'CANCEL', entityId: purchaseId } })).toBe(0);
      // put the 3 pieces back so the cancel can go through
      await api().post('/api/stock/adjustments').set(auth('owner1')).send({ productId: productB, mode: 'increase', quantity: 3, reasonCode: 'COUNT_CORRECTION' }).expect(201);
    });

    it('CANCEL reverses stock, cost and the ledger; payments already made stay as an advance', async () => {
      const before = await balanceOf(supplierId); // -900
      const res = await api().post(`/api/purchases/${purchaseId}/cancel`).set(auth('owner1')).send({ reason: 'supplier sent wrong parts' }).expect(200);
      expect(res.body).toMatchObject({ status: 'cancelled', cancelReason: 'supplier sent wrong parts' });

      expect(await stockOf(productA)).toBe(10);
      expect(await stockOf(productB)).toBe(0);
      expect(await costOf(productA)).toBe(100); // average cost went back
      const moves = await ds.getRepository(StockMovement).find({ where: { referenceId: purchaseId, movementType: 'SUPPLIER_RETURN' } });
      expect(moves).toHaveLength(2);

      const last = await ds.getRepository(SupplierLedgerEntry).findOneOrFail({ where: { supplierId }, order: { id: 'DESC' } });
      expect(last).toMatchObject({ entryType: 'ADJUSTMENT', debit: 2100, balanceAfter: before - 2100 });
      expect(await balanceOf(supplierId)).toBe(before - 2100);
      expect(await ds.getRepository(AuditLog).count({ where: { action: 'CANCEL', entityType: 'purchase', entityId: purchaseId } })).toBe(1);
      // the original ledger rows are still there (nothing deleted)
      expect(await ds.getRepository(SupplierLedgerEntry).count({ where: { supplierId } })).toBeGreaterThanOrEqual(7);
    });

    it('a cancelled purchase cannot be cancelled again, edited, or paid', async () => {
      await api().post(`/api/purchases/${purchaseId}/cancel`).set(auth('owner1')).send({ reason: 'second try here' }).expect(409);
      await api().patch(`/api/purchases/${purchaseId}`).set(auth('owner1')).send({ notes: 'x' }).expect(409);
      await api().post(`/api/suppliers/${supplierId}/payments`).set(auth('owner1')).send({ amount: 1, method: 'CASH', purchaseId }).expect(400);
    });

    it('an inactive supplier cannot receive a new purchase, but can still be paid', async () => {
      const s = await makeSupplier({ openingBalance: 300 });
      await api().patch(`/api/suppliers/${s}/deactivate`).set(auth('owner1')).expect(200);
      await draft(s, [{ productId: productA, quantity: 1, unitCost: 10 }]).expect(400);
      await api().post(`/api/suppliers/${s}/payments`).set(auth('owner1')).send({ amount: 100, method: 'CASH' }).expect(201);
      expect(await balanceOf(s)).toBe(200);
    });

    it('a supplier with purchases cannot be deleted (409)', async () => {
      await api().delete(`/api/suppliers/${supplierId}`).set(auth('owner1')).expect(409);
    });
  });
});
