import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { numeric } from '../common/utils/numeric';

export const LEDGER_TYPES = ['OPENING', 'PURCHASE', 'PAYMENT', 'PURCHASE_RETURN', 'ADJUSTMENT'] as const;
export type LedgerType = (typeof LEDGER_TYPES)[number];

export const PAYMENT_METHODS = ['CASH', 'BANK', 'JAZZCASH', 'EASYPAISA'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

// A shop we buy spare parts from. NOTE: there is no "balance" column on purpose.
// The amount we owe is always the sum of the ledger rows (SRS BR-06).
@Entity('suppliers')
@Index(['name', 'phone'], { unique: true })
export class Supplier {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ type: 'varchar', length: 160 }) name: string;
  @Column({ name: 'contact_person', type: 'varchar', length: 120, nullable: true }) contactPerson: string | null;
  @Column({ type: 'varchar', length: 30 }) phone: string;
  @Column({ type: 'varchar', length: 80, nullable: true }) city: string | null;
  @Column({ type: 'varchar', length: 300, nullable: true }) address: string | null;
  @Column({ type: 'text', nullable: true }) notes: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true }) isActive: boolean;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}

/**
 * The supplier "khata". Rows are only ever ADDED - never edited or deleted. A mistake is fixed by a new row.
 *   credit = we owe the supplier MORE (a purchase, an opening balance)
 *   debit  = we owe the supplier LESS (a payment, a reversal)
 *   balance_after = amount we owe after this row (negative = we paid in advance)
 * The id is a number that grows, so the order of ids is the order the rows were written.
 */
@Entity('supplier_ledger_entries')
export class SupplierLedgerEntry {
  @PrimaryGeneratedColumn('increment') id: number;

  @ManyToOne(() => Supplier, { nullable: false }) @JoinColumn({ name: 'supplier_id' }) supplier: Supplier;
  @Index()
  @Column({ name: 'supplier_id', type: 'uuid' }) supplierId: string;

  @Column({ name: 'entry_type', type: 'varchar', length: 20 }) entryType: LedgerType;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0, transformer: numeric }) debit: number;
  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0, transformer: numeric }) credit: number;
  @Column({ name: 'balance_after', type: 'decimal', precision: 14, scale: 2, transformer: numeric }) balanceAfter: number;

  // Which document caused the row, e.g. 'purchase' + purchase id
  @Column({ name: 'reference_type', type: 'varchar', length: 30, nullable: true }) referenceType: string | null;
  @Column({ name: 'reference_id', type: 'varchar', length: 64, nullable: true }) referenceId: string | null;
  @Column({ type: 'varchar', length: 300, nullable: true }) description: string | null;

  // Business date of the row (purchase date / payment date)
  @Index()
  @Column({ name: 'entry_date', type: 'date' }) entryDate: string;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true }) createdById: string | null;
  @Column({ name: 'created_by_username', type: 'varchar', length: 60, nullable: true }) createdByUsername: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
}

// Money paid TO a supplier. Optionally linked to one purchase bill.
@Entity('supplier_payments')
export class SupplierPayment {
  @PrimaryGeneratedColumn('uuid') id: string;

  @ManyToOne(() => Supplier, { nullable: false }) @JoinColumn({ name: 'supplier_id' }) supplier: Supplier;
  @Index()
  @Column({ name: 'supplier_id', type: 'uuid' }) supplierId: string;

  // The relation is given by name ('Purchase') so this file does not need to import the purchase file.
  @ManyToOne('Purchase', { nullable: true, onDelete: 'SET NULL' }) @JoinColumn({ name: 'purchase_id' }) purchase: object | null;
  @Column({ name: 'purchase_id', type: 'uuid', nullable: true }) purchaseId: string | null;

  @Column({ type: 'decimal', precision: 14, scale: 2, transformer: numeric }) amount: number;
  @Column({ type: 'varchar', length: 12 }) method: PaymentMethod;
  @Column({ type: 'varchar', length: 80, nullable: true }) reference: string | null;
  @Column({ name: 'payment_date', type: 'date' }) paymentDate: string;
  @Column({ type: 'varchar', length: 300, nullable: true }) note: string | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true }) createdById: string | null;
  @Column({ name: 'created_by_username', type: 'varchar', length: 60, nullable: true }) createdByUsername: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
}

export const SUPPLIER_ENTITIES = [Supplier, SupplierLedgerEntry, SupplierPayment];
