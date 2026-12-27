import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { DataSource, IsNull, MoreThan } from 'typeorm';
import { User } from '../users/user.entity';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../email/email.service';
import { PushSubscriptionEntity } from '../notifications/notification.entities';
import { RequestActor } from '../common/interfaces/authenticated-user';
import { PasswordResetToken } from './password-reset-token.entity';

const TTL_MS = 30 * 60_000;
const MAX_PER_HOUR = 3;
export const RESET_REPLY = 'If an account with an email matches, a reset link has been sent. Otherwise ask the shop owner to reset your password.';
const hash = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);
  private readonly pending = new Set<Promise<void>>();

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly config: ConfigService,
    private readonly email: EmailService,
    private readonly audit: AuditService,
  ) {}

  /** Answers at once and does the work afterwards, so neither text nor timing shows whether the account exists. */
  request(identifier: string, actor: RequestActor) {
    const job = this.issue(identifier, actor)
      .catch((e) => this.logger.error(`Password reset request failed: ${(e as Error).message}`))
      .finally(() => this.pending.delete(job));
    this.pending.add(job);
    return { message: RESET_REPLY };
  }

  /** For tests. */
  async idle() {
    await Promise.all([...this.pending]);
  }

  private async issue(identifier: string, actor: RequestActor) {
    const user = await this.ds.getRepository(User).findOne({ where: [{ username: identifier }, { email: identifier }] });
    if (!user?.email || user.status !== 'active') return;

    const base = this.config.get<string>('APP_URL')?.replace(/\/$/, '');
    if (!base) {
      this.logger.warn('APP_URL is not set, so no password reset link can be emailed.');
      return;
    }
    const tokens = this.ds.getRepository(PasswordResetToken);
    const recent = await tokens.count({ where: { userId: user.id, createdAt: MoreThan(new Date(Date.now() - 3600_000)) } });
    if (recent >= MAX_PER_HOUR) return;

    const token = randomBytes(32).toString('hex');
    await tokens.save(tokens.create({ userId: user.id, tokenHash: hash(token), expiresAt: new Date(Date.now() + TTL_MS), usedAt: null }));
    await this.audit.log({ actor: { ...actor, id: user.id, username: user.username }, action: 'PASSWORD_RESET_REQUEST', entityType: 'user', entityId: user.id, entityLabel: user.username });
    // The token sits after '#', so it is never sent to a web server or written to its logs.
    await this.email.sendPasswordReset({ to: user.email, name: user.fullName, link: `${base}/reset-password#token=${token}` });
  }

  async reset(token: string, password: string, actor: RequestActor) {
    const passwordHash = await bcrypt.hash(password, Number(this.config.get('BCRYPT_ROUNDS') ?? 10));
    await this.ds.transaction(async (em) => {
      // One atomic UPDATE claims the token, so two requests can never both use it.
      const claimed = await em.createQueryBuilder().update(PasswordResetToken).set({ usedAt: new Date() })
        .where('token_hash = :h AND used_at IS NULL AND expires_at > now()', { h: hash(token) })
        .returning('user_id').execute();
      const userId: string | undefined = claimed.raw?.[0]?.user_id;
      const user = userId ? await em.findOne(User, { where: { id: userId, status: 'active' } }) : null;
      if (!user) throw new BadRequestException('This reset link is not valid or has expired. Please ask for a new one.');

      await em.update(User, user.id, { passwordHash, mustChangePassword: false, tokenVersion: () => '"token_version" + 1' } as any);
      await em.update(PasswordResetToken, { userId: user.id, usedAt: IsNull() }, { usedAt: new Date() });
      await em.delete(PushSubscriptionEntity, { userId: user.id });
      await this.audit.log({ actor: { ...actor, id: user.id, username: user.username }, action: 'PASSWORD_RESET', entityType: 'user', entityId: user.id, entityLabel: user.username, details: { via: 'email_link' } }, em);
    });
    return { message: 'Your password has been changed. You can sign in now.' };
  }
}
