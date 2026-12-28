import { BadRequestException, ServiceUnavailableException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { DataSource, IsNull, MoreThan, Raw } from 'typeorm';
import { User } from '../users/user.entity';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../email/email.service';
import { PushSubscriptionEntity } from '../notifications/notification.entities';
import { RequestActor } from '../common/interfaces/authenticated-user';
import { PasswordResetToken } from './password-reset-token.entity';

const TTL_MS = 30 * 60_000;
const MAX_PER_HOUR = 3;
export const RESET_REPLY = 'If your staff account has an email address, check its inbox and spam folder for a reset link.';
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
    const unavailable = 'Password reset email is unavailable. Ask the shop owner to check the email settings or reset your password.';
    if (!this.email.canSend()) throw new ServiceUnavailableException(unavailable);
    const base = this.config.get<string>('APP_URL')?.trim().replace(/\/$/, '');
    let appUrl: URL | undefined;
    try { if (base) appUrl = new URL(base); } catch { /* report invalid configuration below */ }
    if (!base || !appUrl || !['http:', 'https:'].includes(appUrl.protocol) || appUrl.search || appUrl.hash || appUrl.username || appUrl.password) {
      this.logger.warn('APP_URL must be a valid frontend base URL without a query or fragment; no password reset link sent.');
      throw new ServiceUnavailableException(unavailable);
    }
    const job = this.issue(identifier.trim().toLowerCase(), actor, base)
      .catch((e) => this.logger.error(`Password reset request failed: ${(e as Error).message}`))
      .finally(() => this.pending.delete(job));
    this.pending.add(job);
    return { message: RESET_REPLY };
  }

  /** For tests. */
  async idle() {
    await Promise.all([...this.pending]);
  }

  private async issue(identifier: string, actor: RequestActor, base: string) {
    const matches = await this.ds.getRepository(User).find({ where: [{ username: Raw((alias) => `LOWER(TRIM(${alias})) = :identifier`, { identifier }) }, { email: Raw((alias) => `LOWER(TRIM(${alias})) = :identifier`, { identifier }) }], take: 2 });
    const user = matches.length === 1 ? matches[0] : undefined;
    if (!user?.email || user.status !== 'active') return;

    const tokens = this.ds.getRepository(PasswordResetToken);
    const recent = await tokens.count({ where: { userId: user.id, createdAt: MoreThan(new Date(Date.now() - 3600_000)) } });
    if (recent >= MAX_PER_HOUR) return;

    const token = randomBytes(32).toString('hex');
    const saved = await tokens.save(tokens.create({ userId: user.id, tokenHash: hash(token), expiresAt: new Date(Date.now() + TTL_MS), usedAt: null }));
    let accepted = false;
    try {
      // Keep the secret in the fragment so it stays out of web server logs.
      accepted = await this.email.sendPasswordReset({ to: user.email.trim(), name: user.fullName, link: `${base}/reset-password#token=${token}` });
    } finally {
      // A transport failure must not consume one of the user's three links.
      if (!accepted) await tokens.delete(saved.id);
    }
    await this.audit.log({ actor: { ...actor, id: user.id, username: user.username }, action: 'PASSWORD_RESET_REQUEST', entityType: 'user', entityId: user.id, entityLabel: user.username, details: { accepted } });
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
