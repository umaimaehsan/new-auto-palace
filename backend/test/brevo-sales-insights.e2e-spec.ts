import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/main';
import { User } from '../src/users/user.entity';
import { Role } from '../src/rbac/role.entity';
import { RbacBootstrapService } from '../src/rbac/rbac-bootstrap.service';
import { CatalogService } from '../src/catalog/catalog.service';
import { CustomersService } from '../src/customers/customers.service';
import { NotificationsService } from '../src/notifications/notifications.service';
import { PasswordResetService } from '../src/auth/password-reset.service';

describe('Brevo and sales / insights workflows (real PostgreSQL, mocked Brevo)', () => {
  let app: NestExpressApplication;
  let ds: DataSource;
  let owner: string;
  let cashier: string;
  let productId: string;
  let customerId: string;
  let cashierId: string;
  const mail: any[] = [];
  let providerStatus = 201;
  let fetchSpy: jest.SpyInstance;
  const api = () => request(app.getHttpServer());
  const headers = (token = owner) => ({ Authorization: `Bearer ${token}` });
  const waitForMail = async (kind: string) => {
    for (let i = 0; i < 100; i++) {
      const found = mail.find(m => m.tags[1] === kind);
      if (found) return found;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    throw new Error(`Expected ${kind} email was not attempted`);
  };
  beforeAll(async () => {
    // Never contact the provider; only collect and inspect outbound payloads.
    fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      expect(url).toBe('https://api.brevo.com/v3/smtp/email');
      expect((init?.headers as Record<string, string>)['api-key']).toBe('fake-test-key');
      mail.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify(providerStatus === 201 ? { messageId: 'mock-id' } : { message: 'mock failure' }), { status: providerStatus });
    });
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    ds = app.get(DataSource);
    await ds.synchronize(true);
    await app.get(RbacBootstrapService).sync();
    await app.get(CatalogService).onApplicationBootstrap();
    await app.get(CustomersService).ensureWalkIn();
    const config = app.get(ConfigService);
    // Replace config through the service instance; the rest of the app uses the test DB.
    const originalGet = config.get.bind(config);
    const overrides: Record<string, string> = { MAIL_ENABLED: 'true', MAIL_PROVIDER: 'brevo', BREVO_API_KEY: 'fake-test-key', MAIL_FROM: 'shop@example.com', MAIL_FROM_NAME: 'New Auto Palace', APP_URL: 'https://shop.test' };
    jest.spyOn(config, 'get').mockImplementation((key: any, ...args: any[]) => key in overrides ? overrides[key] : (originalGet as any)(key, ...args));
    const roles = await ds.getRepository(Role).find();
    const passwordHash = await bcrypt.hash('Test@12345', 4);
    for (const [username, role, email] of [['ownerqa', 'owner', 'owner@shop.test'], ['cashierqa', 'cashier', 'Cashier@shop.test']] as const) {
      const user = await ds.getRepository(User).save(ds.getRepository(User).create({ username, email, fullName: username, roleId: roles.find(r=>r.name===role)!.id, passwordHash, mustChangePassword: false }));
      const login = await api().post('/api/auth/login').send({ identifier: email, password: 'Test@12345' }).expect(200);
      if (role === 'owner') owner = login.body.accessToken;
      else { cashier = login.body.accessToken; cashierId = user.id; }
    }
    const lookups = (await api().get('/api/catalog').set(headers()).expect(200)).body;
    const product = await api().post('/api/products').set(headers()).send({ name: 'QA filter', sku: 'QA-FILTER', categoryId: lookups.categories[0].id, unitId: lookups.units[0].id, quality: 'OEM', salePrice: 100, costPrice: 20, minimumStock: 2, openingStock: 10 }).expect(201);
    productId = product.body.id;
    const customer = await api().post('/api/customers').set(headers()).send({ name: 'QA customer', customerType: 'retail', email: 'customer@example.com', creditLimit: 1000 }).expect(201);
    customerId = customer.body.id;
  });
  afterAll(async () => {
    if (app) {
      await app.get(NotificationsService).idle();
      await app.get(PasswordResetService).idle();
      await app.close();
    }
    fetchSpy?.mockRestore();
    jest.restoreAllMocks();
  });

  it('saves a credit sale, sends its invoice, then records payment even if Brevo rejects the receipt', async () => {
    const sale = await api().post('/api/sales').set(headers()).send({ customerId, items: [{ productId, quantity: 2 }], discount: 10, paidAmount: 100, paymentMethod: 'cash' }).expect(201);
    expect(sale.body).toMatchObject({ total: 190, balanceDue: 90 });
    expect(await waitForMail('invoice')).toMatchObject({ to: [{ email: 'customer@example.com' }] });
    providerStatus = 403;
    const payment = await api().post(`/api/customers/${customerId}/payments`).set(headers()).send({ amount: 20, method: 'cash' }).expect(201);
    expect(payment.body).toMatchObject({ balanceAfter: 70, emailSent: false, emailRequested: true });
    expect(await waitForMail('payment-receipt')).toMatchObject({ to: [{ email: 'customer@example.com' }] });
    providerStatus = 201;
    const available = await api().get(`/api/sales-returns/sale/${sale.body.id}/returnable-items`).set(headers()).expect(200);
    expect(available.body.items[0].remainingQuantity).toBe(2);
    const saleReturnItem = { saleItemId: available.body.items[0].saleItemId, quantity: 1 };
    const returned = await api().post('/api/sales-returns').set(headers()).send({ saleId: sale.body.id, items: [saleReturnItem], refundMethod: 'cash' }).expect(201);
    expect(returned.body).toMatchObject({ total: 95, balanceAdjusted: 70, refundAmount: 25 });
    expect(await waitForMail('sales-return')).toMatchObject({ to: [{ email: 'customer@example.com' }] });
    await api().post('/api/sales-returns').set(headers()).send({ saleId: sale.body.id, items: [{ ...saleReturnItem, quantity: 2 }], refundMethod: 'cash' }).expect(400);
    expect((await api().get(`/api/products/${productId}`).set(headers()).expect(200)).body.currentStock).toBe(9);
    expect((await api().get(`/api/customers/${customerId}`).set(headers()).expect(200)).body.balance).toBe(0);
  });

  it('loads actual analytics, forecast and loyalty and enforces report permissions', async () => {
    expect((await api().get('/api/business-insights/analytics').set(headers()).expect(200)).body.totals).toMatchObject({ revenue: 190, orders: 1 });
    const forecast = (await api().get('/api/business-insights/stock-forecast').set(headers()).expect(200)).body;
    expect(forecast.summary.total).toBe(forecast.summary.outOfStock + forecast.summary.lowStock + forecast.summary.safeStock);
    expect((await api().get('/api/business-insights/loyalty').set(headers()).expect(200)).body[0]).toMatchObject({ customerId, lifetimeSpend: 190, points: 1 });
    await api().get('/api/business-insights/analytics').set(headers(cashier)).expect(403);
  });

  it('a discount request is reviewed once, matches the sale exactly, and cannot be reused', async () => {
    const approval = (await api().post('/api/business-insights/approvals').set(headers(cashier)).send({ subtotal: 100, discountType: 'amount', discountValue: 10, reason: 'Test' }).expect(201)).body;
    await api().post(`/api/business-insights/approvals/${approval.id}/review`).set(headers(cashier)).send({ approved: true }).expect(403);
    const reviews = await Promise.all([1, 2].map(() => api().post(`/api/business-insights/approvals/${approval.id}/review`).set(headers()).send({ approved: true })));
    expect(reviews.map(r => r.status).sort()).toEqual([201, 400]);
    const dto = { customerId, items: [{ productId, quantity: 1 }], discount: 10, paidAmount: 90, paymentMethod: 'cash', approvalRequestId: approval.id };
    await api().post('/api/sales').set(headers(cashier)).send({ ...dto, discount: 9.99, paidAmount: 90.01 }).expect(400);
    await api().post('/api/sales').set(headers(cashier)).send(dto).expect(201);
    await api().post('/api/sales').set(headers(cashier)).send(dto).expect(403);
  });

  it('restores all stock without refunding more than the original discounted invoice', async () => {
    const opening = (await api().get(`/api/products/${productId}`).set(headers()).expect(200)).body.currentStock;
    const sale = (await api().post('/api/sales').set(headers()).send({ customerId, items: [{ productId, quantity: 3 }], discount: 299.98, paidAmount: 0.02, paymentMethod: 'cash' }).expect(201)).body;
    const refunded = [];
    for (let i = 0; i < 3; i++) {
      const available = (await api().get(`/api/sales-returns/sale/${sale.id}/returnable-items`).set(headers()).expect(200)).body;
      expect(available.items[0].remainingQuantity).toBe(3 - i);
      const r = (await api().post('/api/sales-returns').set(headers()).send({ saleId: sale.id, items: [{ saleItemId: available.items[0].saleItemId, quantity: 1 }], refundMethod: 'cash' }).expect(201)).body;
      refunded.push(r.refundAmount);
    }
    expect(refunded).toEqual([0.01, 0, 0.01]);
    expect((await api().get(`/api/products/${productId}`).set(headers()).expect(200)).body.currentStock).toBe(opening);
  });

  it('uses saved mixed-case staff email for recovery and invalidates a reset link when the address is removed', async () => {
    await api().post('/api/auth/forgot-password').send({ identifier: 'cashier@shop.test' }).expect(200);
    await app.get(PasswordResetService).idle();
    const message = await waitForMail('password-reset');
    expect(message.to[0].email).toBe('Cashier@shop.test');
    const token = message.htmlContent.match(/#token=([a-f0-9]{64})/)[1];
    await api().patch(`/api/users/${cashierId}`).set(headers()).send({ email: null }).expect(200);
    await api().post('/api/auth/reset-password').send({ token, password: 'Changed@12345' }).expect(400);
    await api().patch(`/api/customers/${customerId}`).set(headers()).send({ email: null }).expect(200);
    expect((await api().get(`/api/customers/${customerId}`).set(headers()).expect(200)).body.email).toBeNull();
  });
});
