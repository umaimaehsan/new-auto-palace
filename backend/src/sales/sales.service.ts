
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';

import { Sale, SaleItem, SalePayment } from './sales.entities';
import { CreateSaleDto } from './sales.dto';

import { Product } from '../products/product.entities';
import { Customer } from '../customers/customer.entities';

import { StockService } from '../stock/stock.service';
import { CustomerLedgerService } from '../customers/customer-ledger.service';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../email/email.service';
import { formatMoney, NotificationsService } from '../notifications/notifications.service';

import {
  AuthenticatedUser,
  RequestActor,
} from '../common/interfaces/authenticated-user';

import { P } from '../common/constants/permissions';

import {
  round2,
  todayInShop,
} from '../common/utils/money';

import { nextDocumentNumber } from '../common/utils/document-number';
import { BusinessInsightsService } from '../business-insights/business-insights.service';

@Injectable()
export class SalesService {
  constructor(
    @InjectRepository(Sale)
    private readonly sales: Repository<Sale>,

    @InjectDataSource()
    private readonly ds: DataSource,

    private readonly stock: StockService,
    private readonly ledger: CustomerLedgerService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
    private readonly notifications: NotificationsService,
    private readonly insights: BusinessInsightsService,
  ) {}

  // ============================================================
  // CREATE SALE
  // ============================================================

  async create(
    dto: CreateSaleDto,
    actor: RequestActor,
    user: AuthenticatedUser,
  ) {
    const saleId = await this.ds.transaction(async (em) => {
      // Lock customer while processing sale
      const customer = await em.findOne(Customer, {
        where: { id: dto.customerId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!customer) {
        throw new NotFoundException('Customer not found.');
      }

      if (!customer.isActive) {
        throw new BadRequestException(
          'This customer is inactive.',
        );
      }

      // Validate sale items
      if (!dto.items?.length) {
        throw new BadRequestException(
          'Sale must contain at least one product.',
        );
      }

      const productIds = dto.items.map(
        (item) => item.productId,
      );

      if (new Set(productIds).size !== productIds.length) {
        throw new BadRequestException(
          'Duplicate products are not allowed in the same sale.',
        );
      }

      const products = await em.find(Product, {
        where: { id: In(productIds) },
      });

      // Prepare sale lines using normal sale price
      const lines = dto.items.map((item) => {
        const product = products.find(
          (p) => p.id === item.productId,
        );

        if (!product) {
          throw new BadRequestException(
            'One of the selected products does not exist.',
          );
        }

        if (!product.isActive) {
          throw new BadRequestException(
            `Product ${product.name} is inactive.`,
          );
        }

        const quantity = Number(item.quantity);

        if (
          !Number.isSafeInteger(quantity) ||
          quantity <= 0
        ) {
          throw new BadRequestException(
            'Product quantity must be greater than zero.',
          );
        }

        // POS always uses salePrice.
        // Wholesale price is never used here.
        const unitPrice = round2(
          Number(product.salePrice),
        );

        const total = round2(
          quantity * unitPrice,
        );

        return {
          productId: product.id,
          productName: product.name,
          productSku: product.sku,
          quantity,
          unitPrice,
          lineTotal: total,
        };
      });

      // --------------------------------------------------------
      // SUBTOTAL
      // --------------------------------------------------------

      const subtotal = round2(
        lines.reduce(
          (sum, line) => sum + line.lineTotal,
          0,
        ),
      );

      // --------------------------------------------------------
      // DISCOUNT
      // --------------------------------------------------------

      const discountValue = round2(
        Number(dto.discount ?? 0),
      );

      const discountType =
        dto.discountType ?? 'amount';

      if (
        !Number.isFinite(discountValue) ||
        discountValue < 0
      ) {
        throw new BadRequestException(
          'Invalid discount value.',
        );
      }

      if (
        discountValue > 0 &&
        !user.permissions.includes(P.DISCOUNT_APPLY) && !dto.approvalRequestId
      ) {
        throw new ForbiddenException(
          'You do not have permission to apply discounts.',
        );
      }

      let discount = discountValue;

      if (discountType === 'percentage') {
        if (discountValue > 100) {
          throw new BadRequestException(
            'Percentage discount cannot exceed 100%.',
          );
        }

        discount = round2(
          (subtotal * discountValue) / 100,
        );
      }

      if (discount > subtotal) {
        throw new BadRequestException(
          'Discount cannot exceed subtotal.',
        );
      }

      // --------------------------------------------------------
      // TOTAL AND PAYMENT
      // --------------------------------------------------------

      const total = round2(
        subtotal - discount,
      );

      const paidAmount = round2(
        Number(dto.paidAmount),
      );

      if (
        !Number.isFinite(paidAmount) ||
        paidAmount < 0
      ) {
        throw new BadRequestException(
          'Invalid paid amount.',
        );
      }

      if (paidAmount > total) {
        throw new BadRequestException(
          'Paid amount cannot exceed sale total.',
        );
      }

      if (paidAmount > 0 && !dto.paymentMethod) {
        throw new BadRequestException(
          'Payment method is required.',
        );
      }

      if (dto.paymentMethod === 'jazzcash_manual') {
        const reference = dto.paymentReference?.trim();
        if (!user.permissions.includes(P.PAYMENT_RECEIVE)) {
          throw new ForbiddenException('You do not have permission to verify incoming payments.');
        }
        if (dto.paymentVerified !== true) {
          throw new BadRequestException('Confirm that you verified the incoming transfer in the JazzCash account.');
        }
        if (paidAmount <= 0 || !reference || reference.length < 5 || reference.length > 100) {
          throw new BadRequestException('JazzCash payment requires a valid transaction reference and a received amount.');
        }
      }

      const balanceDue = round2(
        total - paidAmount,
      );

      // --------------------------------------------------------
      // CREDIT PERMISSION AND CREDIT LIMIT
      // --------------------------------------------------------

      if (balanceDue > 0) {
        if (!user.permissions.includes(P.CREDIT_SELL)) {
          throw new ForbiddenException(
            'You do not have permission to sell on credit.',
          );
        }

        if (customer.isWalkIn) {
          throw new BadRequestException(
            'Credit sale is not allowed for Walk-in Customer.',
          );
        }

        await this.ledger.assertCanTakeCredit(
          em,
          customer.id,
          balanceDue,
        );
      }

      // --------------------------------------------------------
      // SAVE SALE
      // --------------------------------------------------------

      const sale = await em.save(
        Sale,
        em.create(Sale, {
          invoiceNumber: await nextDocumentNumber(
            em,
            'SAL',
          ),

          customerId: customer.id,
          saleDate: todayInShop(),
          status: 'posted',

          subtotal,
          discount,
          total,
          paidAmount,

          paymentMethod:
            paidAmount > 0
              ? dto.paymentMethod
              : null,

          notes: dto.notes ?? null,

          createdById: actor.id,
          createdByUsername: actor.username,
        }),
      );

      if (discount > 0 && !user.permissions.includes(P.DISCOUNT_APPLY)) {
        if (!dto.approvalRequestId) throw new ForbiddenException('A manager-approved discount request is required.');
        await this.insights.validateAndUseApproval(dto.approvalRequestId, subtotal, discountType, discountValue, actor, sale.id, em);
      }

      // --------------------------------------------------------
      // SAVE SALE ITEMS
      // --------------------------------------------------------

      const saleItems = lines.map((line) =>
        em.create(SaleItem, {
          saleId: sale.id,
          productId: line.productId,
          productName: line.productName,
          productSku: line.productSku,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          lineTotal: line.lineTotal,
        }),
      );

      await em.save(SaleItem, saleItems);

      // A JazzCash personal-wallet transfer is recorded only after the logged-in
      // staff member confirms the credit in the JazzCash app/account history.
      if (paidAmount > 0) {
        await em.save(SalePayment, em.create(SalePayment, {
          saleId: sale.id,
          amount: paidAmount,
          method: dto.paymentMethod!,
          transactionReference: dto.paymentMethod === 'jazzcash_manual'
            ? dto.paymentReference!.trim()
            : null,
          verifiedById: actor.id,
          verifiedByUsername: actor.username,
        }));
      }

      // --------------------------------------------------------
      // STOCK DEDUCTION
      // --------------------------------------------------------

      const orderedLines = [...lines].sort(
        (a, b) =>
          a.productId.localeCompare(b.productId),
      );

      for (const line of orderedLines) {
        await this.stock.applyMovement(em, {
          productId: line.productId,
          type: 'SALE',
          quantityChange: -line.quantity,
          reason: `Sale ${sale.invoiceNumber}`,
          referenceType: 'sale',
          referenceId: sale.id,
          actor,
        });
      }

      // --------------------------------------------------------
      // CUSTOMER LEDGER
      // --------------------------------------------------------

      if (balanceDue > 0) {
        await this.ledger.addEntry(em, {
          customerId: customer.id,
          type: 'SALE',
          debit: balanceDue,
          referenceType: 'sale',
          referenceId: sale.id,
          description: `Credit balance on sale ${sale.invoiceNumber}`,
          entryDate: sale.saleDate,
          actor,
        });
      }

      // --------------------------------------------------------
      // AUDIT LOG
      // --------------------------------------------------------

      await this.audit.log(
        {
          actor,
          action: 'CREATE',
          entityType: 'sale',
          entityId: sale.id,
          entityLabel: sale.invoiceNumber,

          details: {
            customer: customer.name,
            itemCount: lines.length,
            subtotal,
            discount,
            discountType,
            discountValue,
            total,
            paidAmount,
            balanceDue,
            paymentMethod: dto.paymentMethod ?? null,
            paymentReference: dto.paymentReference ?? null,
          },
        },
        em,
      );

      return sale.id;
    });

    const result = await this.findOne(saleId);

    // Everything below runs after the commit and in the background: it can neither undo nor delay the sale.
    this.notifications.dispatch(() => this.notifications.notify({
      type: 'sale',
      params: { invoice: result.invoiceNumber, total: formatMoney(Number(result.total)) },
      url: '/sales-history',
      dedupeKey: `sale:${saleId}`,
    }));
    if (result.balanceDue > 0) this.notifications.dispatch(() => this.alertIfOverLimit(result.customer.id));
    void this.emailInvoice(result).catch(() => undefined);

    return result;
  }

  private async alertIfOverLimit(customerId: string) {
    const customer = await this.ds.getRepository(Customer).findOneByOrFail({ id: customerId });
    await this.notifications.notifyIfOverLimit(customer, await this.ledger.balanceOf(this.ds.manager, customerId));
  }

  private async emailInvoice(sale: Awaited<ReturnType<SalesService['findOne']>>) {
    const customer = await this.ds.getRepository(Customer).findOneBy({ id: sale.customer.id });
    if (!customer?.email) return;
    await this.email.sendInvoice({
      to: customer.email,
      customerName: customer.name,
      invoiceNumber: sale.invoiceNumber,
      saleDate: sale.saleDate,
      items: sale.items.map((i) => ({ productName: i.productName, quantity: Number(i.quantity), unitPrice: Number(i.unitPrice), lineTotal: Number(i.lineTotal) })),
      subtotal: Number(sale.subtotal),
      discount: Number(sale.discount),
      total: Number(sale.total),
      paidAmount: Number(sale.paidAmount),
      balanceDue: sale.balanceDue,
      paymentMethod: sale.paymentMethod,
    });
  }

  // ============================================================
  // SALES HISTORY AND INVOICE SEARCH
  // ============================================================

  async findAll(search?: string) {
    const term = search?.trim();

    const qb = this.sales
      .createQueryBuilder('sale')
      .leftJoinAndSelect('sale.customer', 'customer')
      .orderBy('sale.createdAt', 'DESC');

    if (term) {
      qb.where(
        `(
          sale.invoiceNumber ILIKE :term
          OR customer.name ILIKE :term
          OR customer.phone ILIKE :term
        )`,
        {
          term: `%${term}%`,
        },
      );

      // Return matching invoices
      qb.take(50);
    } else {
      // Default sales history
      qb.take(100);
    }

    const rows = await qb.getMany();

    return rows.map((sale) => ({
      id: sale.id,
      invoiceNumber: sale.invoiceNumber,
      saleDate: sale.saleDate,
      status: sale.status,

      customer: {
        id: sale.customer.id,
        name: sale.customer.name,
        phone: sale.customer.phone,
        isWalkIn: sale.customer.isWalkIn,
      },

      subtotal: sale.subtotal,
      discount: sale.discount,
      total: sale.total,
      paidAmount: sale.paidAmount,

      balanceDue: round2(
        Number(sale.total) -
        Number(sale.paidAmount),
      ),
    }));
  }

  // ============================================================
  // SINGLE SALE DETAILS
  // ============================================================

  async findOne(id: string) {
    const sale = await this.sales.findOne({
      where: { id },
      relations: {
        customer: true,
        payments: true,
      },
    });

    if (!sale) {
      throw new NotFoundException(
        'Sale not found.',
      );
    }

    const items = await this.ds
      .getRepository(SaleItem)
      .find({
        where: {
          saleId: id,
        },
        order: {
          id: 'ASC',
        },
      });

    return {
      id: sale.id,
      invoiceNumber: sale.invoiceNumber,
      saleDate: sale.saleDate,
      status: sale.status,

      customer: {
        id: sale.customer.id,
        name: sale.customer.name,
        phone: sale.customer.phone,
        isWalkIn: sale.customer.isWalkIn,
      },

      subtotal: sale.subtotal,
      discount: sale.discount,
      total: sale.total,
      paidAmount: sale.paidAmount,

      balanceDue: round2(
        Number(sale.total) -
        Number(sale.paidAmount),
      ),

      paymentMethod: sale.paymentMethod,
      payments: (sale.payments || []).map((payment) => ({
        id: payment.id,
        amount: payment.amount,
        method: payment.method,
        transactionReference: payment.transactionReference,
        verifiedByUsername: payment.verifiedByUsername,
        createdAt: payment.createdAt,
      })),
      notes: sale.notes,

      items,

      createdByUsername: sale.createdByUsername,
      createdAt: sale.createdAt,
    };
  }
}
