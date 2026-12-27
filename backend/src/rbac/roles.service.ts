import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Role } from './role.entity';
import { Permission } from './permission.entity';
import { User } from '../users/user.entity';
import { AuditService } from '../audit/audit.service';
import { RequestActor } from '../common/interfaces/authenticated-user';
import { PERMISSION_MODULE_ORDER } from '../common/constants/permissions';

@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectRepository(Permission) private readonly perms: Repository<Permission>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly audit: AuditService,
  ) {}

  async findAll() {
    const roles = await this.roles.find({ relations: { permissions: true }, order: { createdAt: 'ASC' } });
    const counts = await this.ds
      .getRepository(User)
      .createQueryBuilder('u')
      .select('u.roleId', 'roleId')
      .addSelect('COUNT(*)', 'count')
      .groupBy('u.roleId')
      .getRawMany();
    const countMap = new Map(counts.map((c) => [c.roleId, Number(c.count)]));
    return roles.map((r) => ({
      id: r.id,
      name: r.name,
      displayName: r.displayName,
      description: r.description,
      isSystem: r.isSystem,
      userCount: countMap.get(r.id) ?? 0,
      permissions: r.permissions.map((p) => p.code).sort(),
    }));
  }

  async findOne(id: string) {
    const role = await this.roles.findOne({ where: { id }, relations: { permissions: true } });
    if (!role) throw new NotFoundException('Role not found.');
    return role;
  }

  /** Permission catalogue grouped for the matrix screen. */
  async catalogue() {
    const all = await this.perms.find();
    const order = (m: string) => PERMISSION_MODULE_ORDER.indexOf(m);
    return all
      .sort((a, b) => order(a.module) - order(b.module) || a.label.localeCompare(b.label))
      .map((p) => ({ code: p.code, module: p.module, label: p.label, description: p.description, sensitive: p.sensitive }));
  }

  async updatePermissions(id: string, codes: string[], actor: RequestActor) {
    const role = await this.findOne(id);
    if (role.name === 'owner') {
      throw new BadRequestException('The Owner role always keeps every permission and cannot be reduced.');
    }
    const unique = [...new Set(codes)];
    const found = unique.length ? await this.perms.find({ where: { code: In(unique) } }) : [];
    if (found.length !== unique.length) {
      const known = new Set(found.map((p) => p.code));
      throw new BadRequestException(`Unknown permission code(s): ${unique.filter((c) => !known.has(c)).join(', ')}`);
    }
    const before = role.permissions.map((p) => p.code);
    const after = found.map((p) => p.code);
    const added = after.filter((c) => !before.includes(c));
    const removed = before.filter((c) => !after.includes(c));

    await this.ds.transaction(async (em) => {
      role.permissions = found;
      await em.save(Role, role);
      // Revoke live sessions of this role's users so removed rights apply at once (JWT guard re-reads
      // permissions on every request anyway; bumping the version is defence-in-depth for removals).
      if (removed.length) {
        await em.createQueryBuilder().update(User).set({ tokenVersion: () => '"token_version" + 1' }).where('role_id = :id', { id }).execute();
      }
      await this.audit.log(
        {
          actor,
          action: 'PERMISSIONS_CHANGE',
          entityType: 'role',
          entityId: role.id,
          entityLabel: role.displayName,
          details: { added, removed },
        },
        em,
      );
    });
    return { id: role.id, name: role.name, permissions: after.sort(), added, removed };
  }
}
