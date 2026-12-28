import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { DataSource } from 'typeorm';
import * as webpush from 'web-push';

// A throw-away key pair for this run only; no real push service is contacted.
const keys = webpush.generateVAPIDKeys();
process.env.VAPID_PUBLIC_KEY = keys.publicKey;
process.env.VAPID_PRIVATE_KEY = keys.privateKey;
process.env.APP_URL = 'https://shop.test';
process.env.FORGOT_THROTTLE_LIMIT = '7';

jest.mock('web-push', () => ({ ...jest.requireActual('web-push'), sendNotification: jest.fn() }));

import { AppModule } from '../src/app.module';
import { configureApp } from '../src/main';
import { RbacBootstrapService } from '../src/rbac/rbac-bootstrap.service';
import { CatalogService } from '../src/catalog/catalog.service';
import { User } from '../src/users/user.entity';
import { Role } from '../src/rbac/role.entity';
import { Sale } from '../src/sales/sales.entities';
import { EmailService } from '../src/email/email.service';
import { NotificationsService } from '../src/notifications/notifications.service';
import { NotificationEntity, PushSubscriptionEntity } from '../src/notifications/notification.entities';
import { PasswordResetService } from '../src/auth/password-reset.service';

const PASSWORD = 'Test@12345';
const push = webpush.sendNotification as jest.Mock;

describe('Email, password reset and notifications', () => {
  let app: NestExpressApplication;
  let ds: DataSource;
  let notes: NotificationsService;
  let resets: PasswordResetService;
  let email: EmailService;
  let productId: string;
  let customerId: string;
  const tokens: Record<string, string> = {};
  const api = () => request(app.getHttpServer());
  const auth = (u: string) => ({ Authorization: `Bearer ${tokens[u]}` });
  const login = async (u: string, password = PASSWORD) => (await api().post('/api/auth/login').send({ identifier: u, password })).body.accessToken;
  const sell = (quantity: number, paidAmount = quantity * 100) =>
    api().post('/api/sales').set(auth('owner1')).send({ customerId, items: [{ productId, quantity }], paidAmount, ...(paidAmount ? { paymentMethod: 'cash' } : {}) });
  const rows = (type: string) => ds.getRepository(NotificationEntity).find({ where: { type: type as any } });
  const sub = (name: string) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) } });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    ds = app.get(DataSource);
    await ds.synchronize(true);
    await app.get(RbacBootstrapService).sync();
    await app.get(CatalogService).onApplicationBootstrap?.();
    notes = app.get(NotificationsService);
    resets = app.get(PasswordResetService);
    email = app.get(EmailService);
    // This suite supplies a fake delivery service. No external mail is sent.
    jest.spyOn(email, 'canSend').mockReturnValue(true);

    const hash = await bcrypt.hash(PASSWORD, 4);
    const roles = await ds.getRepository(Role).find();
    for (const [username, role, mail] of [['owner1', 'owner', 'owner@shop.test'], ['inventory1', 'inventory', null], ['cashier1', 'cashier', null]] as const) {
      await ds.getRepository(User).save(ds.getRepository(User).create({ username, email: mail, fullName: username, roleId: roles.find((r) => r.name === role)!.id, passwordHash: hash, mustChangePassword: false }));
      tokens[username] = await login(username);
    }

    const lookups = (await api().get('/api/catalog').set(auth('owner1'))).body;
    const product = await api().post('/api/products').set(auth('owner1')).send({
      name: 'Test Filter', sku: 'NT-1', categoryId: lookups.categories[0].id, unitId: lookups.units[0].id, salePrice: 100, quality: 'OEM', minimumStock: 3, openingStock: 10,
    });
    expect(product.status).toBe(201);
    productId = product.body.id;
    const customer = await api().post('/api/customers').set(auth('owner1')).send({ name: 'Ali Motors', customerType: 'retail', phone: '03001234567', email: 'ali@example.com', creditLimit: 1000 });
    expect(customer.body).toEqual(expect.objectContaining({ id: expect.any(String) }));
    customerId = customer.body.id;
  });

  afterAll(async () => {
    await notes.idle();
    await app.close();
  });

  beforeEach(() => { push.mockReset(); push.mockResolvedValue({}); });

  it('accepts only real push services, and needs a login', async () => {
    await api().put('/api/notifications/subscriptions').send(sub('x')).expect(401);
    await api().put('/api/notifications/subscriptions').set(auth('owner1')).send({ ...sub('x'), endpoint: 'https://127.0.0.1/steal' }).expect(400);
    for (const u of ['owner1', 'inventory1']) await api().put('/api/notifications/subscriptions').set(auth(u)).send(sub(u)).expect(200);
  });

  it('emails the invoice after the sale, and a mail or push failure changes nothing', async () => {
    const mail = jest.spyOn(email, 'sendInvoice').mockRejectedValueOnce(new Error('smtp down'));
    push.mockRejectedValue(Object.assign(new Error('push down'), { statusCode: 500 }));
    const res = await sell(1).expect(201);
    await notes.idle();
    await new Promise((r) => setTimeout(r, 100));
    expect(mail).toHaveBeenCalledWith(expect.objectContaining({ to: 'ali@example.com', invoiceNumber: res.body.invoiceNumber, total: 100 }));
    expect(await ds.getRepository(Sale).countBy({ id: res.body.id })).toBe(1);
    mail.mockRestore();
  });

  it('does not wait for a slow mail server', async () => {
    const mail = jest.spyOn(email, 'sendInvoice').mockImplementationOnce(() => new Promise(() => undefined));
    await sell(1).expect(201);
    mail.mockRestore();
  });

  it('sends each kind only to roles that may see it, without cost figures', async () => {
    await notes.idle();
    const owner = await api().get('/api/notifications').set(auth('owner1')).expect(200);
    const stockOnly = await api().get('/api/notifications').set(auth('inventory1')).expect(200);
    expect(owner.body.items.some((n: any) => n.type === 'sale')).toBe(true);
    expect(stockOnly.body.items.some((n: any) => n.type === 'sale')).toBe(false);
    expect(JSON.stringify(owner.body)).not.toMatch(/cost|profit/i);
  });

  it('a rolled-back sale sends nothing', async () => {
    const before = await ds.getRepository(NotificationEntity).count();
    await sell(500).expect(400);
    await notes.idle();
    expect(await ds.getRepository(NotificationEntity).count()).toBe(before);
  });

  it('reports low stock and out of stock once, when the line is crossed', async () => {
    await sell(5).expect(201); // 8 -> 3
    await notes.idle();
    const low = (await rows('low_stock')).length;
    expect(low).toBeGreaterThan(0);
    await sell(1).expect(201); // still low
    await notes.idle();
    expect((await rows('low_stock')).length).toBe(low);
    await sell(2).expect(201); // 0
    await notes.idle();
    expect((await rows('out_of_stock')).length).toBeGreaterThan(0);
    expect((await api().get('/api/notifications').set(auth('inventory1'))).body.items.map((n: any) => n.type).sort()).toEqual(['low_stock', 'out_of_stock']);
  });

  it('reports a customer over the credit limit', async () => {
    await api().patch(`/api/customers/${customerId}`).set(auth('owner1')).send({ creditLimit: 0 }).expect(200);
    await notes.idle();
    expect(await rows('over_limit')).toHaveLength(0); // owes nothing yet
    await api().post('/api/customers').set(auth('owner1')).send({ name: 'Over Limit Co', customerType: 'retail', phone: '03007654321', creditLimit: 100, openingBalance: 500 }).expect(201);
    await notes.idle();
    expect(await rows('over_limit')).toHaveLength(1);
  });

  it('reminds about tasks due today once a day, after the reminder hour', async () => {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
    await api().post('/api/dashboard/tasks').set(auth('owner1')).send({ title: 'Call supplier', dueDate: today }).expect(201);
    await notes.dailyTick(new Date(`${today}T02:00:00+05:00`));
    expect(await rows('tasks_due')).toHaveLength(0);
    await notes.dailyTick(new Date(`${today}T10:00:00+05:00`));
    await notes.dailyTick(new Date(`${today}T11:00:00+05:00`));
    expect(await rows('tasks_due')).toHaveLength(1);
  });

  it('marks read, removes expired subscriptions and only deletes your own', async () => {
    await api().post('/api/notifications/read-all').set(auth('owner1')).expect(200);
    expect((await api().get('/api/notifications').set(auth('owner1'))).body.unread).toBe(0);
    await api().delete('/api/notifications/subscriptions').set(auth('inventory1')).send({ endpoint: sub('owner1').endpoint }).expect(200);
    expect(await ds.getRepository(PushSubscriptionEntity).countBy({ endpoint: sub('owner1').endpoint })).toBe(1);
    push.mockRejectedValue(Object.assign(new Error('gone'), { statusCode: 410 }));
    await notes.notify({ type: 'sale', params: { invoice: 'X', total: '1' }, url: '/sales-history' });
    expect(await ds.getRepository(PushSubscriptionEntity).countBy({ endpoint: sub('owner1').endpoint })).toBe(0);
  });

  it('reports disabled mail uniformly and discards undelivered reset links', async () => {
    const ask = (identifier: string) => api().post('/api/auth/forgot-password').send({ identifier });
    jest.spyOn(email, 'canSend').mockReturnValueOnce(false);
    await ask('nobody').expect(503);
    const send = jest.spyOn(email, 'sendPasswordReset').mockResolvedValue(false);
    await ask('owner1').expect(200);
    await resets.idle();
    expect(send).toHaveBeenCalledTimes(1);
    expect(await ds.query('SELECT id FROM password_reset_tokens')).toHaveLength(0);
    send.mockRestore();
  });

  it('forgot password: same answer for everyone, one-time link, then old password stops working', async () => {
    const send = jest.spyOn(email, 'sendPasswordReset').mockResolvedValue(true);
    const ask = (identifier: string) => api().post('/api/auth/forgot-password').send({ identifier });
    const known = await ask('owner1').expect(200);
    const unknown = await ask('nobody').expect(200);
    const noEmail = await ask('cashier1').expect(200);
    expect(unknown.body).toEqual(known.body);
    expect(noEmail.body).toEqual(known.body);
    await resets.idle();
    expect(send).toHaveBeenCalledTimes(1);
    const token = send.mock.calls[0][0].link.split('#token=')[1];

    const reset = () => api().post('/api/auth/reset-password').send({ token, password: 'Fresh@12345' });
    const both = await Promise.all([reset(), reset()]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 400]);
    await api().get('/api/auth/me').set(auth('owner1')).expect(401); // old session ended
    expect(await login('owner1')).toBeUndefined();
    expect(await login('owner1', 'Fresh@12345')).toEqual(expect.any(String));
    send.mockRestore();
  });

  it('rejects an expired link and rate-limits requests', async () => {
    const send = jest.spyOn(email, 'sendPasswordReset').mockResolvedValue(true);
    await api().post('/api/auth/forgot-password').send({ identifier: 'owner1' }).expect(200);
    await resets.idle();
    const token = send.mock.calls[0][0].link.split('#token=')[1];
    await ds.query(`UPDATE password_reset_tokens SET expires_at = now() - interval '1 minute'`);
    await api().post('/api/auth/reset-password').send({ token, password: 'Other@12345' }).expect(400);
    let status = 200;
    for (let i = 0; i < 4 && status === 200; i++) status = (await api().post('/api/auth/forgot-password').send({ identifier: 'nobody' })).status;
    expect(status).toBe(429);
    send.mockRestore();
  });
});
