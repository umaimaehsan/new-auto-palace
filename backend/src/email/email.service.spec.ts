import { ConfigService } from '@nestjs/config';
import { EmailService } from './email.service';
import { BREVO_ENDPOINT, sendBrevoEmail, parseSender, type OutgoingMail } from './brevo.transport';

const fakeKey = 'fake-api-key-for-tests';
const config = { apiKey: fakeKey, senderEmail: 'shop@example.com', senderName: 'New Auto Palace' };
const msg: OutgoingMail = { to: 'customer@example.com', subject: 'Receipt', html: '<p>hello</p>', kind: 'invoice' };
const response = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('Brevo transactional transport', () => {
  it('uses the HTTPS API and extracts the acceptance ID', async () => {
    const request = jest.fn().mockResolvedValue(response(201, { messageId: '<accepted@example.com>' }));
    await expect(sendBrevoEmail(config, msg, request)).resolves.toBe('<accepted@example.com>');
    const [url, init] = request.mock.calls[0];
    expect(url).toBe(BREVO_ENDPOINT);
    expect(init).toMatchObject({ method: 'POST', redirect: 'error', headers: { 'api-key': fakeKey, 'content-type': 'application/json' } });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(init.body)).toEqual({
      sender: { email: config.senderEmail, name: config.senderName },
      to: [{ email: msg.to }], subject: msg.subject, htmlContent: msg.html, tags: ['new-auto-palace', 'invoice'],
    });
  });
  it.each([400, 401, 403, 429, 500])('reports HTTP %s without exposing response secrets', async (status) => {
    const request = jest.fn().mockResolvedValue(response(status, { message: fakeKey + ' private-token' }));
    const error = await sendBrevoEmail(config, msg, request).catch((e: Error) => e);
    expect(String(error)).toContain(`HTTP ${status}`);
    expect(String(error)).not.toContain(fakeKey);
    expect(String(error)).not.toContain('private-token');
    expect(request).toHaveBeenCalledTimes(1);
  });
  it('does not retry a failed request or treat a missing message ID as successful', async () => {
    const request = jest.fn().mockRejectedValue(new Error(fakeKey));
    await expect(sendBrevoEmail(config, msg, request)).rejects.toThrow('network');
    expect(request).toHaveBeenCalledTimes(1);
    request.mockResolvedValue(response(201, {}));
    await expect(sendBrevoEmail(config, msg, request)).rejects.toThrow('no message ID');
  });
  it('handles a timeout and does not send with invalid addresses or missing keys', async () => {
    const request = jest.fn().mockRejectedValue(new DOMException('timeout', 'TimeoutError'));
    await expect(sendBrevoEmail(config, msg, request)).rejects.toThrow('timed out');
    request.mockClear();
    await expect(sendBrevoEmail({ ...config, apiKey: '' }, msg, request)).rejects.toThrow('configuration');
    await expect(sendBrevoEmail(config, { ...msg, to: 'invalid' }, request)).rejects.toThrow('recipient');
    expect(request).not.toHaveBeenCalled();
    expect(parseSender('New Auto Palace <shop@example.com>')).toEqual({ email: config.senderEmail, name: config.senderName });
  });
});

describe('EmailService templates via Brevo', () => {
  let send: jest.SpyInstance;
  const settings = { MAIL_ENABLED: 'true', MAIL_PROVIDER: 'brevo', BREVO_API_KEY: fakeKey, MAIL_FROM: config.senderEmail, MAIL_FROM_NAME: config.senderName };
  const service = (overrides = {}) => new EmailService(new ConfigService({ ...settings, ...overrides }));

  beforeEach(() => {
    send = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => response(201, { messageId: 'id' }));
  });
  afterEach(() => jest.restoreAllMocks());

  it('connects invoice, password reset, payment, return and CLI test using the same sender', async () => {
    const mail = service();
    const items = [{ productName: '<filter>', quantity: 1, unitPrice: 100, lineTotal: 100 }];
    const to = msg.to;
    expect(await mail.sendInvoice({ to, customerName: 'Ali & Sons', invoiceNumber: 'INV-1', saleDate: '2026-12-28', items, subtotal: 100, discount: 0, total: 100, paidAmount: 70, balanceDue: 30 })).toBe(true);
    expect(await mail.sendPasswordReset({ to, name: 'Ali', link: 'http://localhost:5173/reset-password#token=example' })).toBe(true);
    expect(await mail.sendPaymentReceipt({ to, customerName: 'Ali', amount: 30, method: 'cash', balanceAfter: 0, paymentDate: '2026-12-28' })).toBe(true);
    expect(await mail.sendSalesReturn({ customer: { name: 'Ali', email: to }, returnNumber: 'RET-1', returnDate: '2026-12-28', invoiceNumber: 'INV-1', total: 100, balanceAdjusted: 0, refundAmount: 100, refundMethod: 'cash', items })).toBe(true);
    expect(await mail.sendTest(to)).toBe(true);
    const bodies = send.mock.calls.map(([, init]) => JSON.parse(init.body));
    expect(bodies.map((b) => b.tags[1])).toEqual(['invoice', 'password-reset', 'payment-receipt', 'sales-return', 'test']);
    expect(bodies.every(b => b.sender.email === config.senderEmail && b.to[0].email === to)).toBe(true);
    expect(bodies[0].htmlContent).toContain('&lt;filter&gt;');
    expect(bodies[0].htmlContent).toContain('Ali &amp; Sons');
    expect(bodies[1].htmlContent).toContain('#token=example');
  });
  it('does not contact Brevo while disabled or missing a key', async () => {
    expect(await service({ MAIL_ENABLED: 'false' }).sendTest(msg.to)).toBe(false);
    expect(await service({ BREVO_API_KEY: '' }).sendTest(msg.to)).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });
  it('a provider rejection returns false instead of throwing into transactions', async () => {
    send.mockImplementation(async () => response(403, { message: fakeKey }));
    expect(await service().sendTest(msg.to)).toBe(false);
  });
});
