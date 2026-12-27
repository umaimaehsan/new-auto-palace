import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Product } from '../products/product.entities';
import { numeric } from '../common/utils/numeric';

// Every type of stock change (Step-3 design, section 7).
export const MOVEMENT_TYPES = [
  'OPENING', 'PURCHASE', 'SALE', 'CUSTOMER_RETURN', 'SUPPLIER_RETURN', 'DAMAGE', 'LOSS', 'MANUAL_IN', 'MANUAL_OUT',
] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

@Entity('stock_movements')
export class StockMovement {
  @PrimaryGeneratedColumn('uuid') id: string;

  @ManyToOne(() => Product, { nullable: false }) @JoinColumn({ name: 'product_id' }) product: Product;
  @Index()
  @Column({ name: 'product_id', type: 'uuid' }) productId: string;

  @Column({ name: 'movement_type', type: 'varchar', length: 20 }) movementType: MovementType;

  // + means stock came in, - means stock went out
  @Column({ name: 'quantity_change', type: 'decimal', precision: 12, scale: 3, transformer: numeric }) quantityChange: number;
  @Column({ name: 'quantity_before', type: 'decimal', precision: 12, scale: 3, transformer: numeric }) quantityBefore: number;
  @Column({ name: 'quantity_after', type: 'decimal', precision: 12, scale: 3, transformer: numeric }) quantityAfter: number;

  // Which bill caused it (e.g. 'sale' + sale id). Used by later modules.
  @Column({ name: 'reference_type', type: 'varchar', length: 30, nullable: true }) referenceType: string | null;
  @Column({ name: 'reference_id', type: 'varchar', length: 64, nullable: true }) referenceId: string | null;

  @Column({ type: 'text', nullable: true }) reason: string | null;

  @Column({ name: 'user_id', type: 'uuid', nullable: true }) userId: string | null;
  @Column({ type: 'varchar', length: 60, nullable: true }) username: string | null;
  @Column({ type: 'varchar', length: 40, nullable: true }) workstation: string | null;

  @Index()
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
}
