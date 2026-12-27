import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { AuditLog, AuditOutcome } from './audit-log.entity';
import { sanitizeForAudit } from './audit.sanitizer';
import { RequestActor } from '../common/interfaces/authenticated-user';
import { QueryAuditDto } from './dto/query-audit.dto';
import { buildMeta } from '../common/utils/paginate';

export interface AuditEntry {
  actor: RequestActor | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  entityLabel?: string | null;
  outcome?: AuditOutcome;
  details?: Record<string, any> | null;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(@InjectRepository(AuditLog) private readonly repo: Repository<AuditLog>) {}

  /**
   * Write one audit row. Pass the active `manager` when logging a business change so the audit row
   * commits (or rolls back) in the SAME database transaction as the change itself.
   */
  async log(entry: AuditEntry, manager?: EntityManager): Promise<void> {
    const repo = manager ? manager.getRepository(AuditLog) : this.repo;
    const row = repo.create({
      userId: entry.actor?.id ?? null,
      username: entry.actor?.username ?? null,
      roleName: entry.actor?.roleName ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      entityLabel: entry.entityLabel ?? null,
      outcome: entry.outcome ?? 'success',
      details: entry.details ? sanitizeForAudit(entry.details) : null,
      ipAddress: entry.actor?.ip ?? null,
      workstation: entry.actor?.workstation ?? null,
    });
    if (manager) {
      await repo.save(row); // failure must abort the surrounding transaction
      return;
    }
    try {
      await repo.save(row);
    } catch (err) {
      // Non-transactional events (login failures, denied access) must never break the request path.
      this.logger.error(`Failed to write audit log: ${(err as Error).message}`);
    }
  }

  async search(q: QueryAuditDto) {
    const qb = this.repo.createQueryBuilder('a').orderBy('a.createdAt', 'DESC');
    if (q.userId) qb.andWhere('a.userId = :userId', { userId: q.userId });
    if (q.action) qb.andWhere('a.action = :action', { action: q.action });
    if (q.entityType) qb.andWhere('a.entityType = :entityType', { entityType: q.entityType });
    if (q.outcome) qb.andWhere('a.outcome = :outcome', { outcome: q.outcome });
    if (q.from) qb.andWhere('a.createdAt >= :from', { from: new Date(q.from) });
    if (q.to) {
      const to = new Date(q.to);
      if (q.to.length <= 10) to.setUTCHours(23, 59, 59, 999); // date-only => include the whole day
      qb.andWhere('a.createdAt <= :to', { to });
    }
    if (q.q) {
      qb.andWhere(
        '(a.username ILIKE :q OR a.entityLabel ILIKE :q OR a.entityId ILIKE :q OR a.action ILIKE :q)',
        { q: `%${q.q}%` },
      );
    }
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const [items, total] = await qb.skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items, meta: buildMeta(total, page, limit) };
  }

  /** Distinct filter values for the UI dropdowns. */
  async facets() {
    const actions = await this.repo.createQueryBuilder('a').select('DISTINCT a.action', 'v').orderBy('v').getRawMany();
    const entities = await this.repo.createQueryBuilder('a').select('DISTINCT a.entityType', 'v').orderBy('v').getRawMany();
    return { actions: actions.map((r) => r.v), entityTypes: entities.map((r) => r.v) };
  }
}
