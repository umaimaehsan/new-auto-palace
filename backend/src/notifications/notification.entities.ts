import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export type NotificationType = 'sale' | 'low_stock' | 'out_of_stock' | 'over_limit' | 'tasks_due' | 'approval';

/** One row per device/browser. `endpoint` is unique, so a shared counter PC belongs to whoever enabled it last. */
@Entity('push_subscriptions')
export class PushSubscriptionEntity {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Index()
  @Column({ name: 'user_id', type: 'uuid' }) userId: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 1000 }) endpoint: string;

  @Column({ type: 'varchar', length: 200 }) p256dh: string;
  @Column({ type: 'varchar', length: 100 }) auth: string;
  @Column({ type: 'varchar', length: 2, default: 'en' }) lang: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
}

@Entity('notifications')
@Index(['userId', 'createdAt'])
@Index(['userId', 'dedupeKey'], { unique: true, where: '"dedupe_key" IS NOT NULL' })
export class NotificationEntity {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'user_id', type: 'uuid' }) userId: string;
  @Column({ type: 'varchar', length: 20 }) type: NotificationType;
  /** Values for the message template, so each reader sees it in their own language. */
  @Column({ type: 'jsonb' }) params: Record<string, string>;
  @Column({ type: 'varchar', length: 200 }) url: string;
  /** Stops the same event being sent twice (e.g. the daily task reminder). */
  @Column({ name: 'dedupe_key', type: 'varchar', length: 100, nullable: true }) dedupeKey: string | null;
  @Column({ name: 'read_at', type: 'timestamptz', nullable: true }) readAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
}

export const NOTIFICATION_ENTITIES = [PushSubscriptionEntity, NotificationEntity];
