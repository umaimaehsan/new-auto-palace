import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'used';
@Entity('discount_approval_requests')
export class DiscountApprovalRequest {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column({ name: 'requested_by_id', type: 'uuid' }) requestedById: string;
  @Column({ name: 'requested_by_username', type: 'varchar', length: 60 }) requestedByUsername: string;
  @Column({ type: 'decimal', precision: 12, scale: 2 }) subtotal: number;
  @Column({ name: 'discount_type', type: 'varchar', length: 12 }) discountType: 'amount' | 'percentage';
  @Column({ name: 'discount_value', type: 'decimal', precision: 12, scale: 2 }) discountValue: number;
  @Column({ type: 'text' }) reason: string;
  @Index() @Column({ type: 'varchar', length: 12, default: 'pending' }) status: ApprovalStatus;
  @Column({ name: 'reviewed_by_id', type: 'uuid', nullable: true }) reviewedById: string | null;
  @Column({ name: 'reviewed_by_username', type: 'varchar', length: 60, nullable: true }) reviewedByUsername: string | null;
  @Column({ name: 'review_note', type: 'text', nullable: true }) reviewNote: string | null;
  @Column({ name: 'sale_id', type: 'uuid', nullable: true }) saleId: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt: Date;
}
