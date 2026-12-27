import { BadRequestException, Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In, IsNull, LessThan } from 'typeorm';
import * as webpush from 'web-push';
import { User } from '../users/user.entity';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user';
import { todayInShop } from '../common/utils/money';
import { NotificationEntity, NotificationType, PushSubscriptionEntity } from './notification.entities';
import { NOTIFICATION_PERMISSION, renderNotification } from './notification-messages';
import { SubscribeDto } from './notifications.dto';

export interface NotifyInput {
  type: NotificationType;
  params: Record<string, string>;
  url: string;
  dedupeKey?: string;
  userId?: string; // limit to one person (personal reminders)
}

/** Only real browser push services: the server must never POST to an arbitrary address a client sends. */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|android\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com|([a-z0-9-]+\.)*push\.apple\.com)$/i;

const money = (n: number) => Number(n).toLocaleString('en-PK', { maximumFractionDigits: 2 });
export { money as formatMoney };

@Injectable()
export class NotificationsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly pending = new Set<Promise<void>>();
  private readonly vapid: { subject: string; publicKey: string; privateKey: string } | null = null;
  private timer?: NodeJS.Timeout;

  constructor(@InjectDataSource() private readonly ds: DataSource, private readonly config: ConfigService) {
    const publicKey = config.get<string>('VAPID_PUBLIC_KEY');
    const privateKey = config.get<string>('VAPID_PRIVATE_KEY');
    if (publicKey && privateKey) {
      this.vapid = { publicKey, privateKey, subject: config.get<string>('VAPID_SUBJECT') || 'mailto:owner@example.com' };
    }
  }

  onApplicationBootstrap() {
    if (this.config.get('NODE_ENV') === 'test') return;
    const tick = () => this.dispatch(() => this.dailyTick());
    this.timer = setInterval(tick, 10 * 60_000);
    this.timer.unref();
    tick();
  }

  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
  }

  /** Runs a job in the background. A notification problem can never fail or slow the calling action. */
  dispatch(job: () => Promise<unknown>): void {
    const run = Promise.resolve()
      .then(job)
      .then(() => undefined)
      .catch((e) => this.logger.warn(`Notification job failed: ${(e as Error).message}`))
      .finally(() => this.pending.delete(run));
    this.pending.add(run);
  }

  /** For tests: resolves when background jobs are finished. */
  async idle() {
    while (this.pending.size) await Promise.all([...this.pending]);
  }

  async notify(input: NotifyInput): Promise<void> {
    const users = await this.ds.getRepository(User).find({
      where: { status: 'active', mustChangePassword: false, ...(input.userId ? { id: input.userId } : {}) },
      relations: { role: { permissions: true } },
    });
    const needed = NOTIFICATION_PERMISSION[input.type];

    for (const user of users) {
      if (!user.role.permissions.some((p) => p.code === needed)) continue;
      const inserted = await this.ds.createQueryBuilder().insert().into(NotificationEntity)
        .values({ userId: user.id, type: input.type, params: input.params, url: input.url, dedupeKey: input.dedupeKey ?? null })
        .orIgnore().returning('id').execute();
      if (Array.isArray(inserted.raw) && inserted.raw.length) await this.push(user.id, input);
    }
  }

  private async push(userId: string, input: NotifyInput) {
    if (!this.vapid) return;
    const repo = this.ds.getRepository(PushSubscriptionEntity);
    const subs = await repo.find({ where: { userId } });
    await Promise.all(subs.map(async (s) => {
      const payload = JSON.stringify({ ...renderNotification(input.type, input.params, s.lang), url: input.url, lang: s.lang });
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { vapidDetails: this.vapid!, TTL: 12 * 3600, timeout: 10_000 });
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) await repo.delete(s.id); // the browser dropped this subscription
        else this.logger.warn(`Push failed (status ${status ?? 'network'})`);
      }
    }));
  }

  async notifyIfOverLimit(customer: { id: string; name: string; creditLimit: number; isWalkIn: boolean }, balance: number) {
    if (customer.isWalkIn || balance <= 0 || balance <= customer.creditLimit) return;
    await this.notify({
      type: 'over_limit',
      params: { name: customer.name, balance: money(balance), limit: money(customer.creditLimit) },
      url: `/customers/${customer.id}/ledger`,
      dedupeKey: `limit:${customer.id}:${todayInShop()}`,
    });
  }

  publicConfig() {
    return { publicKey: this.vapid?.publicKey ?? null };
  }

  async subscribe(dto: SubscribeDto, user: AuthenticatedUser) {
    let url: URL;
    try { url = new URL(dto.endpoint); } catch { throw new BadRequestException('Invalid push endpoint.'); }
    if (url.protocol !== 'https:' || url.port || !PUSH_HOSTS.test(url.hostname)) throw new BadRequestException('This browser push service is not supported.');
    await this.ds.getRepository(PushSubscriptionEntity).upsert(
      { userId: user.id, endpoint: dto.endpoint, p256dh: dto.keys.p256dh, auth: dto.keys.auth, lang: dto.lang ?? 'en' },
      ['endpoint'],
    );
    return { message: 'Notifications enabled on this device.' };
  }

  async unsubscribe(endpoint: string, user: AuthenticatedUser) {
    await this.ds.getRepository(PushSubscriptionEntity).delete({ endpoint, userId: user.id });
    return { message: 'Notifications turned off on this device.' };
  }

  async list(user: AuthenticatedUser) {
    const types = (Object.keys(NOTIFICATION_PERMISSION) as NotificationType[]).filter((t) => user.permissions.includes(NOTIFICATION_PERMISSION[t]));
    if (!types.length) return { items: [], unread: 0 };
    const repo = this.ds.getRepository(NotificationEntity);
    const where = { userId: user.id, type: In(types) };
    const [items, unread] = await Promise.all([
      repo.find({ where, order: { createdAt: 'DESC' }, take: 20 }),
      repo.count({ where: { ...where, readAt: IsNull() } }),
    ]);
    return { items: items.map((n) => ({ id: n.id, type: n.type, params: n.params, url: n.url, readAt: n.readAt, createdAt: n.createdAt })), unread };
  }

  async markRead(user: AuthenticatedUser, id?: string) {
    await this.ds.getRepository(NotificationEntity).update({ userId: user.id, readAt: IsNull(), ...(id ? { id } : {}) }, { readAt: new Date() });
    return { ok: true };
  }

  /** Once-a-day reminder for to-do items due today (shop timezone), plus clean-up of old rows. */
  async dailyTick(now = new Date()) {
    const hour = Number(now.toLocaleString('en-US', { timeZone: 'Asia/Karachi', hour: '2-digit', hourCycle: 'h23' }));
    if (hour < Number(this.config.get('TASK_REMINDER_HOUR') ?? 9)) return;
    const today = todayInShop();
    const rows: { user_id: string; count: string }[] = await this.ds.query(
      `SELECT created_by_id AS user_id, COUNT(*) AS count FROM dashboard_tasks WHERE status = 'pending' AND due_date = $1 GROUP BY created_by_id`,
      [today],
    );
    for (const r of rows) {
      await this.notify({ type: 'tasks_due', userId: r.user_id, params: { count: String(r.count) }, url: '/dashboard', dedupeKey: `tasks:${today}` });
    }
    await this.ds.getRepository(NotificationEntity).delete({ createdAt: LessThan(new Date(now.getTime() - 30 * 86_400_000)) });
  }
}
