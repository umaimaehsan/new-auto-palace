import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { Supplier, PaymentMethod } from '../suppliers/supplier.entities';
import { Product } from '../products/product.entities';
import { numeric } from '../common/utils/numeric';

export const PURCHASE_STATUSES = ['draft', 'posted', 'cancelled'] as const;
export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number];

// A supplier bill. draft = can still be edited | posted = stock received, cannot be edited | cancelled = reversed.
@Entity('purchases')
export class Purchase {
  @PrimaryGeneratedColumn('uuid') id: string;

  // Made by the server, e.g. PUR-2026-0001
  @Index({ unique: true })
  @Column({ name: 'purchase_number', type: 'varchar', length: 20 }) purchaseNumber: string;

  @ManyToOne(() => Supplier, { nullable: false }) @JoinColumn({ name: 'supplier_id' }) supplier: Supplier;
  @Index()
  @Column({ name: 'supplier_id', type: 'uuid' }) supplierId: string;

  @Column({ name: 'supplier_invoice_no', type: 'varchar', length: 60, nullable: true }) supplierInvoiceNo: string | null;
  @Index()
  @Column({ name: 'purchase_date', type: 'date' }) purchaseDate: string;
  @Column({ type: 'varchar', length: 12, default: 'draft' }) status: PurchaseStatus;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0, transformer: numeric }) subtotal: number;
  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0, transformer: numeric }) discount: number;
  // Freight / loading / any extra cost on the bill
  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0, transformer: numeric }) freight: number;
  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0, transformer: numeric }) total: number;

  // Money paid against this bill. While a draft this is the amount "paid now" that will be recorded on posting.
  @Column({ name: 'paid_amount', type: 'decimal', precision: 14, scale: 2, default: 0, transformer: numeric }) paidAmount: number;
  @Column({ name: 'payment_method', type: 'varchar', length: 12, nullable: true }) paymentMethod: PaymentMethod | null;

  @Column({ type: 'text', nullable: true }) notes: string | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true }) createdById: string | null;
  @Column({ name: 'created_by_username', type: 'varchar', length: 60, nullable: true }) createdByUsername: string | null;

  @Column({ name: 'posted_at', type: 'timestamptz', nullable: true }) postedAt: Date | null;
  @Column({ name: 'cancelled_at', type: 'timestamptz', nullable: true }) cancelledAt: Date | null;
  @Column({ name: 'cancel_reason', type: 'text', nullable: true }) cancelReason: string | null;
  @Column({ name: 'cancelled_by_username', type: 'varchar', length: 60, nullable: true }) cancelledByUsername: string | null;

  @OneToMany(() => PurchaseItem, (i) => i.purchase) items: PurchaseItem[];

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}

@Entity('purchase_items')
export class PurchaseItem {
  @PrimaryGeneratedColumn('uuid') id: string;

  @ManyToOne(() => Purchase, (p) => p.items, { nullable: false, onDelete: 'CASCADE' }) @JoinColumn({ name: 'purchase_id' }) purchase: Purchase;
  @Index()
  @Column({ name: 'purchase_id', type: 'uuid' }) purchaseId: string;

  @ManyToOne(() => Product, { nullable: false }) @JoinColumn({ name: 'product_id' }) product: Product;
  @Column({ name: 'product_id', type: 'uuid' }) productId: string;

  // Position of the line on the bill (so the bill reads in the order it was typed)
  @Column({ name: 'line_no', type: 'int', default: 0 }) lineNo: number;

  // Name and SKU are copied here so an old bill still reads correctly if the product is renamed later.
  @Column({ name: 'product_name', type: 'varchar', length: 160 }) productName: string;
  @Column({ name: 'product_sku', type: 'varchar', length: 40 }) productSku: string;

  @Column({ type: 'decimal', precision: 12, scale: 3, transformer: numeric }) quantity: number;
  @Column({ name: 'unit_cost', type: 'decimal', precision: 12, scale: 2, transformer: numeric }) unitCost: number;
  @Column({ name: 'line_total', type: 'decimal', precision: 14, scale: 2, transformer: numeric }) lineTotal: number;
}

export const PURCHASE_ENTITIES = [Purchase, PurchaseItem];
