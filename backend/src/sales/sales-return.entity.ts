import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { Sale, SaleItem } from './sales.entities';
import { Product } from '../products/product.entities';
import { numeric } from '../common/utils/numeric';

export type SalesReturnRefundMethod =
  | 'cash'
  | 'online'
  | 'customer_credit';

@Entity('sales_returns')
@Index(['saleId', 'createdAt'])
export class SalesReturn {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Sale, { nullable: false })
  @JoinColumn({ name: 'sale_id' })
  sale: Sale;

  @Index()
  @Column({ name: 'sale_id', type: 'uuid' })
  saleId: string;

  @Index({ unique: true })
  @Column({ name: 'return_number', type: 'varchar', length: 30 })
  returnNumber: string;

  @Column({ name: 'return_date', type: 'date' })
  returnDate: string;

  @Column({ type: 'decimal', precision: 14, scale: 2, transformer: numeric })
  total: number;

  @Column({
    name: 'balance_adjusted',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
    transformer: numeric,
  })
  balanceAdjusted: number;

  @Column({
    name: 'refund_amount',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
    transformer: numeric,
  })
  refundAmount: number;

  @Column({ name: 'refund_method', type: 'varchar', length: 20 })
  refundMethod: SalesReturnRefundMethod;

  @Column({ name: 'refund_reference', type: 'varchar', length: 100, nullable: true })
  refundReference: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  reason: string | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  @Column({ name: 'created_by_username', type: 'varchar', length: 60, nullable: true })
  createdByUsername: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

@Entity('sales_return_items')
@Index(['returnId'])
export class SalesReturnItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => SalesReturn, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'return_id' })
  salesReturn: SalesReturn;

  @Column({ name: 'return_id', type: 'uuid' })
  returnId: string;

  @ManyToOne(() => SaleItem, { nullable: false })
  @JoinColumn({ name: 'sale_item_id' })
  saleItem: SaleItem;

  @Column({ name: 'sale_item_id', type: 'uuid' })
  saleItemId: string;

  @ManyToOne(() => Product, { nullable: false })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ name: 'product_id', type: 'uuid' })
  productId: string;

  @Column({ name: 'product_name', type: 'varchar', length: 160 })
  productName: string;

  @Column({ name: 'product_sku', type: 'varchar', length: 40 })
  productSku: string;

  @Column({ type: 'decimal', precision: 12, scale: 3, transformer: numeric })
  quantity: number;

  @Column({ name: 'unit_price', type: 'decimal', precision: 12, scale: 2, transformer: numeric })
  unitPrice: number;

  @Column({ name: 'line_total', type: 'decimal', precision: 14, scale: 2, transformer: numeric })
  lineTotal: number;
}

export const SALES_RETURN_ENTITIES = [SalesReturn, SalesReturnItem];