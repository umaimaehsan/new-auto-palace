import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import { Sale, SaleItem } from './sales.entities';
import {
  SalesReturn,
  SalesReturnItem,
} from './sales-return.entity';
import { CreateSalesReturnDto } from './sales-return.dto';

import { Customer } from '../customers/customer.entities';
import { StockService } from '../stock/stock.service';
import { CustomerLedgerService } from '../customers/customer-ledger.service';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../email/email.service';

import { RequestActor } from '../common/interfaces/authenticated-user';
import { round2, todayInShop } from '../common/utils/money';
import { nextDocumentNumber } from '../common/utils/document-number';
import { allocateNetLineTotals, refundLineValue } from './return-valuations';

const round3 = (value: number): number =>
  Math.round((value + Number.EPSILON) * 1000) / 1000;

@Injectable()
export class SalesReturnsService {
  constructor(
    @InjectDataSource()
    private readonly ds: DataSource,

    @InjectRepository(SalesReturn)
    private readonly returns: Repository<SalesReturn>,

    private readonly stock: StockService,
    private readonly ledger: CustomerLedgerService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
  ) {}

  async create(dto: CreateSalesReturnDto, actor: RequestActor) {
    const returnId = await this.ds.transaction(async (em) => {
      const sale = await em.findOne(Sale, {
        where: { id: dto.saleId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!sale) {
        throw new NotFoundException('Original sale not found.');
      }

      if (sale.status !== 'posted') {
        throw new BadRequestException(
          'Returns are not allowed against a cancelled sale.',
        );
      }

      if (!dto.items?.length) {
        throw new BadRequestException('At least one return item is required.');
      }

      if (new Set(dto.items.map((x) => x.saleItemId)).size !== dto.items.length) {
        throw new BadRequestException('Duplicate sale items are not allowed.');
      }

      const customer = await em.findOne(Customer, {
        where: { id: sale.customerId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!customer) {
        throw new NotFoundException('Sale customer not found.');
      }

      const saleItems = await em.find(SaleItem, {
        where: { saleId: sale.id },
      });

      const previousRows = await em
        .createQueryBuilder(SalesReturnItem, 'ri')
        .innerJoin(SalesReturn, 'r', 'r.id = ri.returnId')
        .select('ri.saleItemId', 'saleItemId')
        .addSelect('COALESCE(SUM(ri.quantity), 0)', 'returnedQuantity')
        .addSelect('COALESCE(SUM(ri.line_total), 0)', 'returnedAmount')
        .where('r.saleId = :saleId', { saleId: sale.id })
        .groupBy('ri.saleItemId')
        .getRawMany();

      const returnedMap = new Map<string, { quantity: number; amount: number }>(
        previousRows.map((row) => [row.saleItemId, { quantity: Number(row.returnedQuantity), amount: Number(row.returnedAmount) }]),
      );
      // Allocate the actual discounted invoice total rather than rounding every
      // partial return independently; past returns also count towards the cap.
      const netValues = allocateNetLineTotals(Number(sale.total), saleItems);
      let remainingInvoiceValue = round2(Math.max(0,
        Number(sale.total) - previousRows.reduce((sum, row) => sum + Number(row.returnedAmount), 0),
      ));

      const lines = [...dto.items].sort((a, b) => a.saleItemId.localeCompare(b.saleItemId)).map((requested) => {
        const original = saleItems.find(
          (item) => item.id === requested.saleItemId,
        );

        if (!original) {
          throw new BadRequestException(
            'A selected item does not belong to this sale.',
          );
        }

        const quantity = Number(requested.quantity);
        const originalQuantity = Number(original.quantity);
        const alreadyReturned = returnedMap.get(original.id) ?? { quantity: 0, amount: 0 };
        const remaining = round3(originalQuantity - alreadyReturned.quantity);

        if (!Number.isSafeInteger(quantity) || quantity <= 0) {
          throw new BadRequestException('Invalid return quantity.');
        }

        if (quantity > remaining + 0.000001) {
          throw new BadRequestException(
            `${original.productName}: only ${remaining} quantity remains available for return.`,
          );
        }

        const unitPrice = Number(original.unitPrice);
        const lineTotal = round2(Math.min(remainingInvoiceValue, refundLineValue(
          netValues.get(original.id) ?? 0, originalQuantity, alreadyReturned.quantity, alreadyReturned.amount, quantity,
        )));
        remainingInvoiceValue = round2(remainingInvoiceValue - lineTotal);

        return {
          saleItemId: original.id,
          productId: original.productId,
          productName: original.productName,
          productSku: original.productSku,
          quantity,
          unitPrice,
          lineTotal,
        };
      });

      const total = round2(
        lines.reduce((sum, line) => sum + line.lineTotal, 0),
      );

      // A fully discounted/rounded-to-zero line still needs its stock restored;
      // a zero-value return has no cash refund or ledger entry.
      if (dto.refundMethod === 'customer_credit' && customer.isWalkIn) {
        throw new BadRequestException(
          'Customer credit is not available for the Walk-in Customer.',
        );
      }

      const currentBalance = customer.isWalkIn
        ? 0
        : await this.ledger.balanceOf(em, customer.id);

      // Only positive outstanding balance is offset.
      const balanceAdjusted = round2(
        Math.min(Math.max(currentBalance, 0), total),
      );

      // Cash/online is only paid for the amount remaining after offset.
      const refundAmount =
        dto.refundMethod === 'customer_credit'
          ? 0
          : round2(total - balanceAdjusted);

      const returnNumber = await nextDocumentNumber(em, 'RET');
      const returnDate = todayInShop();

      const salesReturn = await em.save(
        SalesReturn,
        em.create(SalesReturn, {
          saleId: sale.id,
          returnNumber,
          returnDate,
          total,
          balanceAdjusted,
          refundAmount,
          refundMethod: dto.refundMethod,
          refundReference: dto.refundReference?.trim() || null,
          reason: dto.reason?.trim() || null,
          createdById: actor.id,
          createdByUsername: actor.username,
        }),
      );

      const returnItems = lines.map((line) =>
        em.create(SalesReturnItem, {
          returnId: salesReturn.id,
          ...line,
        }),
      );

      await em.save(SalesReturnItem, returnItems);

      // Restore stock in deterministic product order.
      const orderedLines = [...lines].sort((a, b) =>
        a.productId.localeCompare(b.productId),
      );

      for (const line of orderedLines) {
        await this.stock.applyMovement(em, {
          productId: line.productId,
          type: 'CUSTOMER_RETURN',
          quantityChange: line.quantity,
          reason: `Customer return ${returnNumber}`,
          referenceType: 'sales_return',
          referenceId: salesReturn.id,
          actor,
        });
      }

      // Customer-credit returns credit the full return amount.
      // Cash/online returns only credit the amount used to clear debt.
      if (!customer.isWalkIn) {
        const ledgerCredit =
          dto.refundMethod === 'customer_credit'
            ? total
            : balanceAdjusted;

        if (ledgerCredit > 0) {
          await this.ledger.addEntry(em, {
            customerId: customer.id,
            type: 'ADJUSTMENT',
            credit: ledgerCredit,
            referenceType: 'sales_return',
            referenceId: salesReturn.id,
            description: `Sales return ${returnNumber} against invoice ${sale.invoiceNumber}`,
            entryDate: returnDate,
            actor,
          });
        }
      }

      await this.audit.log(
        {
          actor,
          action: 'CREATE',
          entityType: 'sales_return',
          entityId: salesReturn.id,
          entityLabel: returnNumber,
          details: {
            originalInvoice: sale.invoiceNumber,
            customer: customer.name,
            total,
            balanceAdjusted,
            refundAmount,
            refundMethod: dto.refundMethod,
            itemCount: lines.length,
          },
        },
        em,
      );

      return salesReturn.id;
    });

    const result = await this.findOne(returnId);

    // Email is a notification only. A mail-server failure must not turn a
    // successfully committed sales return into a failed API request.
    // Not awaited: the counter must not wait for the mail server.
    void this.email.sendSalesReturn(result).catch(() => undefined);

    return result;
  }

  async findAll() {
    const rows = await this.returns.find({
      relations: {
        sale: {
          customer: true,
        },
      },
      order: {
        createdAt: 'DESC',
      },
      take: 100,
    });

    return rows.map((r) => ({
      id: r.id,
      returnNumber: r.returnNumber,
      returnDate: r.returnDate,
      saleId: r.saleId,
      invoiceNumber: r.sale.invoiceNumber,
      customer: {
        id: r.sale.customer.id,
        name: r.sale.customer.name,
        phone: r.sale.customer.phone,
        email: r.sale.customer.email,
      },
      total: r.total,
      balanceAdjusted: r.balanceAdjusted,
      refundAmount: r.refundAmount,
      refundMethod: r.refundMethod,
      refundReference: r.refundReference,
      reason: r.reason,
      createdAt: r.createdAt,
    }));
  }

  async findOne(id: string) {
    const r = await this.returns.findOne({
      where: { id },
      relations: {
        sale: {
          customer: true,
        },
      },
    });

    if (!r) {
      throw new NotFoundException('Sales return not found.');
    }

    const items = await this.ds.getRepository(SalesReturnItem).find({
      where: { returnId: id },
      order: { id: 'ASC' },
    });

    return {
      id: r.id,
      returnNumber: r.returnNumber,
      returnDate: r.returnDate,
      saleId: r.saleId,
      invoiceNumber: r.sale.invoiceNumber,
      customer: {
        id: r.sale.customer.id,
        name: r.sale.customer.name,
        phone: r.sale.customer.phone,
        email: r.sale.customer.email,
      },
      total: r.total,
      balanceAdjusted: r.balanceAdjusted,
      refundAmount: r.refundAmount,
      refundMethod: r.refundMethod,
      refundReference: r.refundReference,
      reason: r.reason,
      items,
      createdByUsername: r.createdByUsername,
      createdAt: r.createdAt,
    };
  }

  async getSaleReturnableItems(saleId: string) {
    const sale = await this.ds.getRepository(Sale).findOne({
      where: { id: saleId },
      relations: { customer: true },
    });

    if (!sale) {
      throw new NotFoundException('Sale not found.');
    }

    if (sale.status !== 'posted') {
      throw new BadRequestException('This sale is cancelled.');
    }

    const items = await this.ds.getRepository(SaleItem).find({
      where: { saleId },
      order: { id: 'ASC' },
    });

    const returnedRows = await this.ds
      .createQueryBuilder()
      .select('ri.sale_item_id', 'saleItemId')
      .addSelect('COALESCE(SUM(ri.quantity), 0)', 'returnedQuantity')
      .addSelect('COALESCE(SUM(ri.line_total), 0)', 'returnedAmount')
      .from(SalesReturnItem, 'ri')
      .innerJoin(SalesReturn, 'r', 'r.id = ri.return_id')
      .where('r.sale_id = :saleId', { saleId })
      .groupBy('ri.sale_item_id')
      .getRawMany();

    const returnedMap = new Map<string, { quantity: number; amount: number }>(
      returnedRows.map((row) => [row.saleItemId, { quantity: Number(row.returnedQuantity), amount: Number(row.returnedAmount) }]),
    );
    const netValues = allocateNetLineTotals(Number(sale.total), items);
    const remainingRefundValue = round2(Math.max(0, Number(sale.total) - returnedRows.reduce((sum, row) => sum + Number(row.returnedAmount), 0)));

    return {
      sale: {
        id: sale.id,
        invoiceNumber: sale.invoiceNumber,
        saleDate: sale.saleDate,
        customer: {
          id: sale.customer.id,
          name: sale.customer.name,
          phone: sale.customer.phone,
          isWalkIn: sale.customer.isWalkIn,
        },
        total: sale.total,
        remainingRefundValue,
      },
      items: items.map((item) => {
        const returned = returnedMap.get(item.id) ?? { quantity: 0, amount: 0 };
        return {
          saleItemId: item.id,
          productId: item.productId,
          productName: item.productName,
          productSku: item.productSku,
          quantity: item.quantity,
          returnedQuantity: returned.quantity,
          returnedAmount: returned.amount,
          netLineTotal: netValues.get(item.id) ?? 0,
          remainingQuantity: round3(Number(item.quantity) - returned.quantity),
          unitPrice: item.unitPrice,
        };
      }),
    };
  }
}