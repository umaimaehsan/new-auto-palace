
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { Transporter } from 'nodemailer';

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
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: Transporter | null = null;

  constructor(private readonly config: ConfigService) {}

  private getTransporter(): Transporter | null {
    if (this.config.get<string>('MAIL_ENABLED') !== 'true') {
      return null;
    }

    if (this.transporter) return this.transporter;

    const host = this.config.get<string>('MAIL_HOST');
    const user = this.config.get<string>('MAIL_USER');
    const pass = this.config.get<string>('MAIL_PASS');

    if (!host || !user || !pass) {
      this.logger.warn('Email is enabled but SMTP settings are incomplete.');
      return null;
    }

    this.transporter = nodemailer.createTransport({
      host,
      port: Number(this.config.get('MAIL_PORT') ?? 587),
      secure: this.config.get('MAIL_SECURE') === 'true',
      auth: { user, pass },
      // A slow mail server must give up instead of hanging.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });

    return this.transporter;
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

    const transporter = this.getTransporter();
    if (!transporter) return false;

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

    try {
      await transporter.sendMail({
        from:
          this.config.get<string>('MAIL_FROM') ||
          this.config.get<string>('MAIL_USER'),
        to: data.to,
        subject: `New Auto Palace invoice ${data.invoiceNumber}`,
        html,
      });

      return true;
    } catch (error) {
      this.logger.error(
        `Invoice email failed for ${data.invoiceNumber}: ${(error as Error).message}`,
      );
      return false;
    }
  }

  async sendPasswordReset(data: { to: string; name: string; link: string }): Promise<boolean> {
    const transporter = this.getTransporter();
    if (!transporter) return false;

    try {
      await transporter.sendMail({
        from: this.config.get<string>('MAIL_FROM') || this.config.get<string>('MAIL_USER'),
        to: data.to,
        subject: 'New Auto Palace - reset your password',
        html: `
          <div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;color:#0B1F3A">
            <h2>Reset your password</h2>
            <p>Dear ${this.esc(data.name)}, use this link within 30 minutes. It works once.</p>
            <p><a href="${this.esc(data.link)}">Choose a new password</a></p>
            <p>If you did not ask for this, ignore this email. Your password stays the same.</p>
          </div>`,
      });
      return true;
    } catch (error) {
      // The link is deliberately not logged.
      this.logger.error(`Password reset email failed: ${(error as Error).message}`);
      return false;
    }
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

    const transporter = this.getTransporter();
    if (!transporter) return false;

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

    try {
      await transporter.sendMail({
        from:
          this.config.get<string>('MAIL_FROM') ||
          this.config.get<string>('MAIL_USER'),
        to: data.to,
        subject: 'New Auto Palace payment receipt',
        html,
      });

      return true;
    } catch (error) {
      this.logger.error(
        `Payment email failed: ${(error as Error).message}`,
      );
      return false;
    }
  }

  async sendSalesReturn(data: SalesReturnMail): Promise<boolean> {
    const to = data.customer?.email;

    if (!to) {
      this.logger.debug(
        `Sales return ${data.returnNumber}: customer email not available.`,
      );
      return false;
    }

    const transporter = this.getTransporter();
    if (!transporter) return false;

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

    try {
      await transporter.sendMail({
        from:
          this.config.get<string>('MAIL_FROM') ||
          this.config.get<string>('MAIL_USER'),
        to,
        subject: `New Auto Palace - Sales Return ${data.returnNumber}`,
        html,
      });

      this.logger.log(
        `Sales return email sent: ${data.returnNumber}`,
      );

      return true;
    } catch (error) {
      this.logger.error(
        `Sales return email failed for ${data.returnNumber}: ${(error as Error).message}`,
      );
      return false;
    }
  }
}
