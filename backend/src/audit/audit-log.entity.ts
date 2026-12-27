import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export type AuditOutcome = 'success' | 'failure' | 'denied';

/**
 * Immutable, server-side activity log (Requirements section 5 + SRS FR-USER / BR-17).
 * There is intentionally NO update or delete path for this table anywhere in the API.
 */
@Entity('audit_logs')
@Index(['createdAt'])
@Index(['entityType', 'entityId'])
@Index(['userId'])
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Nullable: failed logins and system events have no authenticated user. */
  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId: string | null;

  /** Snapshots so the log stays readable even if the user is later renamed / archived. */
  @Column({ name: 'username', type: 'varchar', length: 60, nullable: true })
  username: string | null;

  @Column({ name: 'role_name', type: 'varchar', length: 40, nullable: true })
  roleName: string | null;

  @Column({ type: 'varchar', length: 40 })
  action: string;

  @Column({ name: 'entity_type', type: 'varchar', length: 40 })
  entityType: string;

  @Column({ name: 'entity_id', type: 'varchar', length: 64, nullable: true })
  entityId: string | null;

  @Column({ name: 'entity_label', type: 'varchar', length: 160, nullable: true })
  entityLabel: string | null;

  @Column({ type: 'varchar', length: 10, default: 'success' })
  outcome: AuditOutcome;

  /** Sanitised before/after or request metadata. Never contains passwords or tokens. */
  @Column({ type: 'jsonb', nullable: true })
  details: Record<string, any> | null;

  @Column({ name: 'ip_address', type: 'varchar', length: 64, nullable: true })
  ipAddress: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  workstation: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
