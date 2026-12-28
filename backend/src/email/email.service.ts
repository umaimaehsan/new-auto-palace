
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { Transporter } from 'nodemailer';
import { BrevoDeliveryError, isMailAddress, OutgoingMail, parseSender, sendBrevoEmail } from './brevo.transport';

type MailLine = {
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
};

type InvoiceMail = {
  to?: string | null;
  customerName: string;
  invoiceNumber: string;
  saleDate: string;
  items: MailLine[];
  subtotal: number;
  discount: number;
  total: number;
  paidAmount: number;
  balanceDue: number;
  paymentMethod?: string | null;
};

type SalesReturnMail = {
  returnNumber: string;
  returnDate: string;
  invoiceNumber: string;
  customer: {
    name: string;
    email?: string | null;
  };
  total: number;
  balanceAdjusted: number;
  refundAmount: number;
  refundMethod: string;
  refundReference?: string | null;
  reason?: string | null;
  items: MailLine[];
};

@Injectable()
export class EmailService implements OnModuleInit {
  private readonly logger = new Logger(EmailService.name);
  private transporter: Transporter | null = null;

  constructor(private readonly config: ConfigService) {}

  private get provider() {
    // Preserve existing SMTP installations unless the API transport is explicitly selected.
    return (this.config.get<string>('MAIL_PROVIDER') || 'smtp').trim().toLowerCase();
  }

  private get enabled() {
    return this.config.get<string>('MAIL_ENABLED') === 'true';
  }

  private get sender() {
    return parseSender(
      this.config.get<string>('MAIL_FROM') || (this.provider === 'smtp' ? this.config.get<string>('MAIL_USER') || '' : ''),
      this.config.get<string>('MAIL_FROM_NAME') || 'New Auto Palace',
    );
  }

  private configurationIssue(): string | null {
    if (!['brevo', 'smtp'].includes(this.provider)) return 'MAIL_PROVIDER must be brevo or smtp';
    if (!isMailAddress(this.sender.email)) return 'MAIL_FROM must be a valid sender address';
    if (this.provider === 'brevo' && !this.config.get<string>('BREVO_API_KEY')?.trim()) return 'BREVO_API_KEY is missing';
    if (this.provider === 'smtp' && !['MAIL_HOST', 'MAIL_USER', 'MAIL_PASS'].every((key) => this.config.get<string>(key)?.trim())) return 'SMTP settings are incomplete';
    return null;
  }

  canSend(): boolean {
    return this.enabled && !this.configurationIssue();
  }

  onModuleInit() {
    if (!this.enabled) {
      this.logger.log('Email disabled (MAIL_ENABLED is not true).');
      return;
    }
    const issue = this.configurationIssue();
    if (issue) this.logger.warn(`Email configuration incomplete: ${issue}`);
    else this.logger.log(`Email transport configured: ${this.provider} (delivery not yet verified).`);
  }

  private getTransporter(): Transporter {
    if (this.transporter) return this.transporter;
    this.transporter = nodemailer.createTransport({
      host: this.config.get<string>('MAIL_HOST'),
      port: Number(this.config.get('MAIL_PORT') ?? 587),
      secure: this.config.get('MAIL_SECURE') === 'true',
      requireTLS: this.config.get('MAIL_SECURE') !== 'true',
      auth: { user: this.config.get<string>('MAIL_USER'), pass: this.config.get<string>('MAIL_PASS') },
      connectionTimeout: 5_000,
      greetingTimeout: 5_000,
      socketTimeout: 8_000,
    });
    return this.transporter;
  }

  /** All templates share this transport. Never throw across a committed business transaction. */
  private async deliver(mail: OutgoingMail): Promise<boolean> {
    if (!this.enabled) return false;
    const issue = this.configurationIssue();
    if (issue) {
      this.logger.warn(`Email skipped (${mail.kind}): ${issue}`);
      return false;
    }
    if (!isMailAddress(mail.to)) {
      this.logger.warn(`Email skipped (${mail.kind}): invalid recipient address`);
      return false;
    }
    try {
      const sender = this.sender;
      if (this.provider === 'brevo') {
        await sendBrevoEmail({
          apiKey: this.config.getOrThrow<string>('BREVO_API_KEY'),
          senderEmail: sender.email,
          senderName: sender.name,
        }, mail);
      } else {
        const result = await this.getTransporter().sendMail({
          from: { name: sender.name, address: sender.email },
          to: mail.to, subject: mail.subject, html: mail.html, text: mail.text,
        });
        if (!result.accepted?.length) throw new Error('SMTP did not accept recipient');
      }
      this.logger.log(`Email accepted by ${this.provider} (${mail.kind}); check provider logs for delivery.`);
      return true;
    } catch (error) {
      const reason = error instanceof BrevoDeliveryError ? error.message : 'check SMTP configuration and connectivity';
      this.logger.error(`Email failed (${mail.kind}): ${reason}`);
      return false;
    }
  }

  async sendTest(to: string): Promise<boolean> {
    return this.deliver({ to, subject: 'New Auto Palace - email connection test',
      kind: 'test', html: '<p>Your New Auto Palace email transport accepted this test message.</p>' });
  }

  private money(value: number) {
    return `Rs. ${Number(value || 0).toLocaleString('en-PK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  private esc(value: unknown) {
    return String(value ?? '').replace(/[&<>"']/g, (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c] as string,
    );
  }

  async sendInvoice(data: InvoiceMail): Promise<boolean> {
    if (!data.to) return false;

    const rows = data.items
      .map(
        (item) =>
          `<tr>
            <td>${this.esc(item.productName)}</td>
            <td align="right">${item.quantity}</td>
            <td align="right">${this.money(item.lineTotal)}</td>
          </tr>`,
      )
      .join('');

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:680px;margin:auto;color:#1f2937">
        <h1 style="color:#ea580c">NEW AUTO PALACE</h1>
        <h2>Sales invoice ${this.esc(data.invoiceNumber)}</h2>
        <p>Dear ${this.esc(data.customerName)}, thank you for your purchase.</p>
        <p>Date: ${this.esc(data.saleDate)}</p>
        <table style="width:100%;border-collapse:collapse">
          <thead>
            <tr>
              <th align="left">Product</th>
              <th>Qty</th>
              <th align="right">Amount</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <hr/>
        <p>Subtotal: ${this.money(data.subtotal)}</p>
        <p>Discount: ${this.money(data.discount)}</p>
        <h3>Total: ${this.money(data.total)}</h3>
        <p>Paid: ${this.money(data.paidAmount)}</p>
        <p>Balance due: ${this.money(data.balanceDue)}</p>
        <p>Payment method: ${this.esc(data.paymentMethod || 'Not paid')}</p>
        <p>Thank you for shopping with New Auto Palace.</p>
      </div>`;

    return this.deliver({ to: data.to, subject: `New Auto Palace invoice ${data.invoiceNumber}`, html, kind: 'invoice' });
  }

  async sendPasswordReset(data: { to: string; name: string; link: string }): Promise<boolean> {
    return this.deliver({
      to: data.to, subject: 'New Auto Palace - reset your password', kind: 'password-reset',
      text: `Use this link once within 30 minutes to reset your New Auto Palace password. If the button fails, paste the entire link into the reset form on your login device.\n${data.link}`,
      html: `
          <div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;color:#0B1F3A">
            <h2>Reset your password</h2>
            <p>Dear ${this.esc(data.name)}, use this link within 30 minutes. It works once.</p>
            <p><a href="${this.esc(data.link)}">Choose a new password</a></p>
            <p>If the button fails, open Forgot password on your login device, choose "Paste reset link" and paste the entire link below. Do not share it.</p>
            <p style="word-break:break-all">${this.esc(data.link)}</p>
            <p>If you did not ask for this, ignore this email. Your password stays the same.</p>
          </div>`,
    });
  }

  async sendPaymentReceipt(data: {
    to?: string | null;
    customerName: string;
    amount: number;
    method: string;
    reference?: string | null;
    balanceAfter: number;
    paymentDate: string;
  }): Promise<boolean> {
    if (!data.to) return false;

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;color:#1f2937">
        <h1 style="color:#ea580c">NEW AUTO PALACE</h1>
        <h2>Payment received</h2>
        <p>Dear ${this.esc(data.customerName)}, we have recorded your payment.</p>
        <p>Amount: <b>${this.money(data.amount)}</b></p>
        <p>Method: ${this.esc(data.method)}</p>
        <p>Reference: ${this.esc(data.reference || '-')}</p>
        <p>Date: ${this.esc(data.paymentDate)}</p>
        <p>Remaining balance: <b>${this.money(data.balanceAfter)}</b></p>
      </div>`;

    return this.deliver({ to: data.to, subject: 'New Auto Palace payment receipt', html, kind: 'payment-receipt' });
  }

  async sendSalesReturn(data: SalesReturnMail): Promise<boolean> {
    const to = data.customer?.email;

    if (!to) {
      this.logger.debug(
        `Sales return ${data.returnNumber}: customer email not available.`,
      );
      return false;
    }

    const rows = (data.items || [])
      .map(
        (item) => `
          <tr>
            <td style="padding:8px;border-bottom:1px solid #eee">
              ${this.esc(item.productName)}
            </td>
            <td align="right" style="padding:8px;border-bottom:1px solid #eee">
              ${item.quantity}
            </td>
            <td align="right" style="padding:8px;border-bottom:1px solid #eee">
              ${this.money(item.lineTotal)}
            </td>
          </tr>`,
      )
      .join('');

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:680px;margin:auto;color:#1f2937">
        <h1 style="color:#ea580c">NEW AUTO PALACE</h1>
        <h2>Sales Return Confirmation</h2>

        <p>Dear ${this.esc(data.customer.name)},</p>
        <p>Your sales return has been recorded successfully.</p>

        <p><b>Return Number:</b> ${this.esc(data.returnNumber)}</p>
        <p><b>Original Invoice:</b> ${this.esc(data.invoiceNumber)}</p>
        <p><b>Return Date:</b> ${this.esc(data.returnDate)}</p>

        <table style="width:100%;border-collapse:collapse;margin-top:15px">
          <thead>
            <tr>
              <th align="left" style="padding:8px">Product</th>
              <th align="right" style="padding:8px">Qty</th>
              <th align="right" style="padding:8px">Amount</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>

        <hr style="margin:20px 0"/>

        <p>Return Total: <b>${this.money(data.total)}</b></p>
        <p>Balance Adjusted: ${this.money(data.balanceAdjusted)}</p>
        <h3>Refund Amount: ${this.money(data.refundAmount)}</h3>

        <p>Refund Method: ${this.esc(data.refundMethod)}</p>
        <p>Refund Reference: ${this.esc(data.refundReference || '-')}</p>
        <p>Reason: ${this.esc(data.reason || '-')}</p>

        <p>Thank you for shopping with New Auto Palace.</p>
      </div>`;

    return this.deliver({ to, subject: `New Auto Palace - Sales Return ${data.returnNumber}`, html, kind: 'sales-return' });
  }
}
