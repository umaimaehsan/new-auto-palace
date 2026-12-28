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

const PASSWORD = 'Test@12345';

describe('Module 2 - products, stock, import', () => {
  let app: INestApplication;
  let ds: DataSource;
  let lookups: any;
  const tokens: Record<string, string> = {};
  const api = () => request(app.getHttpServer());
  const auth = (who: string) => ({ Authorization: `Bearer ${tokens[who]}` });

  const newProduct = (over: Record<string, any> = {}) => ({
    name: 'Test Brake Pad', sku: 'T-001', categoryId: lookups.categories[0].id, unitId: lookups.units[0].id,
    quality: 'OEM', salePrice: 1000, costPrice: 600, minimumStock: 5, openingStock: 10, barcodes: ['111222333'],
    partNumbers: [{ partNumber: 'OEM-1', numberType: 'OEM' }], ...over,
  });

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
    for (const [username, role] of [['owner1', 'owner'], ['cashier1', 'cashier'], ['stock1', 'inventory']]) {
      await ds.getRepository(User).save(ds.getRepository(User).create({ username, fullName: username, roleId: roles[role], passwordHash: hash, mustChangePassword: false }));
      tokens[username] = (await api().post('/api/auth/login').send({ identifier: username, password: PASSWORD })).body.accessToken;
    }
    lookups = (await api().get('/api/catalog').set(auth('owner1'))).body;
  });

  afterAll(() => app.close());

  describe('Catalog lookups', () => {
    it('returns seeded dropdown data', () => {
      expect(lookups.categories.length).toBeGreaterThan(5);
      expect(lookups.vehicleBrands.find((b: any) => b.name === 'Toyota').models.length).toBeGreaterThan(0);
    });
    it('creates a category (201) and rejects a duplicate (409)', async () => {
      await api().post('/api/catalog/categories').set(auth('owner1')).send({ name: 'Wipers' }).expect(201);
      await api().post('/api/catalog/categories').set(auth('owner1')).send({ name: 'Wipers' }).expect(409);
    });
    it('cashier cannot create a category (403)', async () => {
      await api().post('/api/catalog/categories').set(auth('cashier1')).send({ name: 'Nope' }).expect(403);
    });
  });

  describe('Products CRUD', () => {
    let id: string;

    it('rejects invalid input (400)', async () => {
      const res = await api().post('/api/products').set(auth('owner1')).send({ name: 'A', sku: 'bad sku!', salePrice: -5 }).expect(400);
      expect(res.body.details.length).toBeGreaterThan(2);
    });

    it('cashier cannot create a product (403)', async () => {
      await api().post('/api/products').set(auth('cashier1')).send(newProduct()).expect(403);
      expect(await ds.getRepository(Product).count()).toBe(0);
    });

    it('creates a product with opening stock, a stock movement and an audit entry', async () => {
      const res = await api().post('/api/products').set(auth('owner1')).send(newProduct()).expect(201);
      id = res.body.id;
      expect(res.body.currentStock).toBe(10);
      expect(res.body.barcodes).toHaveLength(1);
      const move = await ds.getRepository(StockMovement).findOneByOrFail({ productId: id });
      expect(move).toMatchObject({ movementType: 'OPENING', quantityChange: 10, quantityAfter: 10 });
      expect(await ds.getRepository(AuditLog).count({ where: { action: 'CREATE', entityId: id } })).toBe(1);
    });

    it('rejects duplicate SKU and duplicate barcode (409)', async () => {
      await api().post('/api/products').set(auth('owner1')).send(newProduct({ barcodes: ['999'] })).expect(409);
      await api().post('/api/products').set(auth('owner1')).send(newProduct({ sku: 'T-002' })).expect(409);
    });

    it('hides cost price from users without cost.view (BR-10)', async () => {
      const owner = await api().get(`/api/products/${id}`).set(auth('owner1')).expect(200);
      expect(owner.body.costPrice).toBe(600);
      const cashier = await api().get(`/api/products/${id}`).set(auth('cashier1')).expect(200);
      expect(cashier.body).not.toHaveProperty('costPrice');
      const list = await api().get('/api/products').set(auth('stock1')).expect(200);
      expect(JSON.stringify(list.body)).not.toContain('costPrice');
    });

    it('stock staff create ignores cost price (no cost.view)', async () => {
      const res = await api().post('/api/products').set(auth('stock1')).send(newProduct({ sku: 'T-003', barcodes: ['333'], costPrice: 999 })).expect(201);
      const row = await ds.getRepository(Product).findOneByOrFail({ id: res.body.id });
      expect(row.costPrice).toBe(0);
    });

    it('searches by name, SKU, part number and barcode', async () => {
      for (const q of ['brake', 'T-001', 'OEM-1', '111222']) {
        const res = await api().get(`/api/products?q=${q}`).set(auth('owner1')).expect(200);
        expect(res.body.items.map((p: any) => p.id)).toContain(id);
      }
      const none = await api().get('/api/products?q=zzzzzz').set(auth('owner1')).expect(200);
      expect(none.body.items).toHaveLength(0);
    });

    it('updates a product and logs a before/after diff; SKU cannot be changed', async () => {
      await api().patch(`/api/products/${id}`).set(auth('owner1')).send({ salePrice: 1200 }).expect(200);
      const row = await ds.getRepository(AuditLog).findOneOrFail({ where: { action: 'UPDATE', entityId: id } });
      expect(row.details!.changes.salePrice).toEqual({ from: 1000, to: 1200 });
      await api().patch(`/api/products/${id}`).set(auth('owner1')).send({ sku: 'HACK' }).expect(400);
    });

    it('deactivates (DELETE) and reactivates a product', async () => {
      await api().delete(`/api/products/${id}`).set(auth('owner1')).expect(200);
      const active = await api().get('/api/products?q=T-001').set(auth('owner1'));
      expect(active.body.items).toHaveLength(0);
      const inactive = await api().get('/api/products?q=T-001&status=inactive').set(auth('owner1'));
      expect(inactive.body.items).toHaveLength(1);
      await api().patch(`/api/products/${id}/activate`).set(auth('owner1')).expect(200);
    });

    it('stats show stock counts; cost value only for owner', async () => {
      const owner = (await api().get('/api/products/stats').set(auth('owner1'))).body;
      expect(owner.total).toBe(2);
      expect(owner.stockValueAtCost).toBe(6000);
      const stock = (await api().get('/api/products/stats').set(auth('stock1'))).body;
      expect(stock.stockValueAtCost).toBeNull();
    });
  });

  describe('Stock adjustments', () => {
    let id: string;
    beforeAll(async () => { id = (await ds.getRepository(Product).findOneByOrFail({ sku: 'T-001' })).id; });

    it('increase adds stock and writes a movement', async () => {
      await api().post('/api/stock/adjustments').set(auth('owner1')).send({ productId: id, mode: 'increase', quantity: 5, reasonCode: 'COUNT_CORRECTION' }).expect(201);
      expect((await ds.getRepository(Product).findOneByOrFail({ id })).currentStock).toBe(15);
    });
    it('decrease with DAMAGE creates a DAMAGE movement', async () => {
      await api().post('/api/stock/adjustments').set(auth('owner1')).send({ productId: id, mode: 'decrease', quantity: 2, reasonCode: 'DAMAGE', notes: 'water damage' }).expect(201);
      const m = await ds.getRepository(StockMovement).findOneOrFail({ where: { productId: id, movementType: 'DAMAGE' } });
      expect(m.quantityChange).toBe(-2);
      expect(m.reason).toContain('water damage');
    });
    it('"set exact" works out the difference', async () => {
      await api().post('/api/stock/adjustments').set(auth('owner1')).send({ productId: id, mode: 'set', quantity: 20, reasonCode: 'COUNT_CORRECTION' }).expect(201);
      expect((await ds.getRepository(Product).findOneByOrFail({ id })).currentStock).toBe(20);
    });
    it('blocks negative stock (400) and leaves stock unchanged', async () => {
      const res = await api().post('/api/stock/adjustments').set(auth('owner1')).send({ productId: id, mode: 'decrease', quantity: 500, reasonCode: 'LOSS' }).expect(400);
      expect(res.body.message).toContain('Not enough stock');
      expect((await ds.getRepository(Product).findOneByOrFail({ id })).currentStock).toBe(20);
    });
    it('cashier cannot adjust stock (403)', async () => {
      await api().post('/api/stock/adjustments').set(auth('cashier1')).send({ productId: id, mode: 'increase', quantity: 1, reasonCode: 'COUNT_CORRECTION' }).expect(403);
    });
    it('movement history is filterable and balanced (before + change = after)', async () => {
      const res = await api().get(`/api/stock/movements?productId=${id}`).set(auth('owner1')).expect(200);
      expect(res.body.items.length).toBe(4);
      for (const m of res.body.items) expect(m.quantityBefore + m.quantityChange).toBe(m.quantityAfter);
      const manual = await api().get('/api/stock/movements?group=damage').set(auth('owner1')).expect(200);
      expect(manual.body.items.every((m: any) => ['DAMAGE', 'LOSS'].includes(m.movementType))).toBe(true);
    });
    it('two adjustments at the same time never make stock negative', async () => {
      await api().post('/api/stock/adjustments').set(auth('owner1')).send({ productId: id, mode: 'set', quantity: 10, reasonCode: 'COUNT_CORRECTION' }).expect(201);
      const calls = [1, 2, 3].map(() => api().post('/api/stock/adjustments').set(auth('owner1')).send({ productId: id, mode: 'decrease', quantity: 6, reasonCode: 'LOSS' }));
      const results = await Promise.all(calls);
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect((await ds.getRepository(Product).findOneByOrFail({ id })).currentStock).toBe(4);
    });
  });

  describe('Bulk import', () => {
    const rows = [
      { name: 'Import Pad A', sku: 'IMP-1', category: 'Brakes & Friction', salePrice: '1500', quality: 'Genuine', openingStock: '7', barcode: 'B-IMP-1', costPrice: '900' },
      { name: 'Import Pad B', sku: 'IMP-2', category: 'New Import Category', salePrice: '800' },
      { name: 'Duplicate of existing', sku: 'T-001', category: 'Filters', salePrice: '100' },
      { name: 'Bad price', sku: 'IMP-3', category: 'Filters', salePrice: 'abc' },
      { name: 'Same SKU in file', sku: 'IMP-1', category: 'Filters', salePrice: '100' },
    ];

    it('preview flags duplicates and errors without saving anything', async () => {
      const before = await ds.getRepository(Product).count();
      const res = await api().post('/api/import/products/preview').set(auth('owner1')).send({ rows }).expect(200);
      expect(res.body).toMatchObject({ total: 5, valid: 2, duplicates: 2, errors: 1 });
      expect(res.body.flagged.find((r: any) => r.row === 4).messages.join()).toContain('Sale price');
      expect(await ds.getRepository(Product).count()).toBe(before);
    });
    it('cashier cannot import (403)', async () => {
      await api().post('/api/import/products/preview').set(auth('cashier1')).send({ rows }).expect(403);
    });
    it('rejects an empty file (400)', async () => {
      await api().post('/api/import/products/preview').set(auth('owner1')).send({ rows: [] }).expect(400);
    });
    it('commit saves only valid rows, creates opening stock, new category, batch record and audit', async () => {
      const res = await api().post('/api/import/products/commit').set(auth('owner1')).send({ fileName: 'test.csv', rows }).expect(201);
      expect(res.body).toEqual({ total: 5, imported: 2, skipped: 3 });
      const p = await ds.getRepository(Product).findOneByOrFail({ sku: 'IMP-1' });
      expect(p.currentStock).toBe(7);
      expect(p.costPrice).toBe(900);
      expect(await ds.getRepository(StockMovement).count({ where: { productId: p.id, movementType: 'OPENING' } })).toBe(1);
      const cats = (await api().get('/api/catalog').set(auth('owner1'))).body.categories;
      expect(cats.map((c: any) => c.name)).toContain('New Import Category');
      expect(await ds.getRepository(AuditLog).count({ where: { action: 'IMPORT' } })).toBe(1);
      const hist = await api().get('/api/import/products/history').set(auth('owner1')).expect(200);
      expect(hist.body[0]).toMatchObject({ fileName: 'test.csv', imported: 2, skipped: 3 });
    });
    it('rejects fractional opening and minimum quantities during import', async () => {
      const invalid = [{ ...rows[0], sku: 'FRACT-A', barcode: 'FRACT001', openingStock: '1.2' }, { ...rows[1], sku: 'FRACT-B', minimumStock: '2.5' }];
      const check = await api().post('/api/import/products/preview').set(auth('owner1')).send({ rows: invalid }).expect(200);
      expect(check.body).toMatchObject({ errors: 2, valid: 0 });
      expect(check.body.flagged[0].messages.join()).toContain('whole number');
      const commit = await api().post('/api/import/products/commit').set(auth('owner1')).send({ rows: invalid }).expect(201);
      expect(commit.body.imported).toBe(0);
    });

    it('importing the same file again adds nothing (no overwrite)', async () => {
      const res = await api().post('/api/import/products/commit').set(auth('owner1')).send({ rows }).expect(201);
      expect(res.body.imported).toBe(0);
    });
  });

  it('export needs data.export (cashier 403, owner gets cost column)', async () => {
    await api().get('/api/products/export').set(auth('cashier1')).expect(403);
    const res = await api().get('/api/products/export').set(auth('owner1')).expect(200);
    expect(res.body[0]).toHaveProperty('costPrice');
  });
});
