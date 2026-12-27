import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { numeric } from '../common/utils/numeric';

export const CUSTOMER_TYPES = ['retail', 'workshop', 'wholesale'] as const;
export type CustomerType = (typeof CUSTOMER_TYPES)[number];

export const CUSTOMER_LEDGER_TYPES = ['OPENING', 'SALE', 'PAYMENT', 'ADJUSTMENT'] as const;
export type CustomerLedgerType = (typeof CUSTOMER_LEDGER_TYPES)[number];

export const CUSTOMER_PAYMENT_METHODS = ['cash', 'online'] as const;

// A person or workshop that buys from us. There is no "balance" column on purpose:
// what the customer owes is always the sum of the ledger rows.
@Entity('customers')
@Index(['phone'], { unique: true, where: '"phone" IS NOT NULL' })
export class Customer {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 20 }) code: string; // CUST-0001

  @Column({ type: 'varchar', length: 160 }) name: string;
  @Column({ type: 'varchar', length: 20, nullable: true }) phone: string | null;
  @Column({ type: 'varchar', length: 254, nullable: true }) email: string | null; // digits only, e.g. 03001234567
  @Column({ name: 'customer_type', type: 'varchar', length: 12, default: 'retail' }) customerType: CustomerType;
  @Column({ type: 'varchar', length: 80, nullable: true }) city: string | null;
  @Column({ type: 'varchar', length: 300, nullable: true }) address: string | null;
  @Column({ type: 'text', nullable: true }) notes: string | null;

  // The most this customer may owe us (udhaar). 0 = no credit.
  @Column({ name: 'credit_limit', type: 'decimal', precision: 14, scale: 2, default: 0, transformer: numeric }) creditLimit: number;

  // The one built-in "Walk-in Customer" used for cash sales. It cannot be edited or deactivated.
  @Column({ name: 'is_walk_in', type: 'boolean', default: false }) isWalkIn: boolean;
  @Column({ name: 'is_active', type: 'boolean', default: true }) isActive: boolean;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}

/**
 * The customer "khata". Rows are only ever ADDED - never edited or deleted. A mistake is fixed by a new row.
 *   debit  = the customer owes us MORE  (a credit sale, an opening balance)
 *   credit = the customer owes us LESS  (a payment received, a correction)
 *   balance_after = what the customer owes after this row (negative = he paid in advance)
 * (This is the mirror image of the supplier ledger from Module 3.)
 */
@Entity('customer_ledger_entries')
export class CustomerLedgerEntry {
  @PrimaryGeneratedColumn('increment') id: number;

  @ManyToOne(() => Customer, { nullable: false }) @JoinColumn({ name: 'customer_id' }) customer: Customer;
  @Index()
  @Column({ name: 'customer_id', type: 'uuid' }) customerId: string;

  @Column({ name: 'entry_type', type: 'varchar', length: 12 }) entryType: CustomerLedgerType;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0, transformer: numeric }) debit: number;
  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0, transformer: numeric }) credit: number;
  @Column({ name: 'balance_after', type: 'decimal', precision: 14, scale: 2, transformer: numeric }) balanceAfter: number;

  // Which document caused the row, e.g. 'sale' + sale id (Module 5)
  @Column({ name: 'reference_type', type: 'varchar', length: 30, nullable: true }) referenceType: string | null;
  @Column({ name: 'reference_id', type: 'varchar', length: 64, nullable: true }) referenceId: string | null;
  @Column({ type: 'varchar', length: 300, nullable: true }) description: string | null;

  @Index()
  @Column({ name: 'entry_date', type: 'date' }) entryDate: string;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true }) createdById: string | null;
  @Column({ name: 'created_by_username', type: 'varchar', length: 60, nullable: true }) createdByUsername: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
}

// Money received FROM a customer to reduce his udhaar.
@Entity('customer_payments')
export class CustomerPayment {
  @PrimaryGeneratedColumn('uuid') id: string;

  @ManyToOne(() => Customer, { nullable: false }) @JoinColumn({ name: 'customer_id' }) customer: Customer;
  @Index()
  @Column({ name: 'customer_id', type: 'uuid' }) customerId: string;

  @Column({ type: 'decimal', precision: 14, scale: 2, transformer: numeric }) amount: number;
  @Column({ type: 'varchar', length: 10 }) method: string; // cash | online
  @Column({ type: 'varchar', length: 80, nullable: true }) reference: string | null;
  @Column({ name: 'payment_date', type: 'date' }) paymentDate: string;
  @Column({ type: 'varchar', length: 300, nullable: true }) note: string | null;

  @Column({ name: 'received_by_id', type: 'uuid', nullable: true }) receivedById: string | null;
  @Column({ name: 'received_by_username', type: 'varchar', length: 60, nullable: true }) receivedByUsername: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
}

export const CUSTOMER_ENTITIES = [Customer, CustomerLedgerEntry, CustomerPayment];
