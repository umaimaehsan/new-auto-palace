import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Permission } from './permission.entity';
import { Role } from './role.entity';
import { ALL_PERMISSION_CODES, PERMISSION_CATALOG, SYSTEM_ROLES } from '../common/constants/permissions';

/**
 * Idempotent startup sync:
 *  1. upserts the permission catalogue from code,
 *  2. creates the 4 system roles with their DEFAULT permissions only if they do not exist yet,
 *  3. makes sure the owner always holds every permission (so new modules never lock the owner out).
 * Manual edits to manager / cashier / inventory made in the matrix are never overwritten.
 */
@Injectable()
export class RbacBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger(RbacBootstrapService.name);

  constructor(
    @InjectRepository(Permission) private readonly perms: Repository<Permission>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
  ) {}

  async onApplicationBootstrap() {
    await this.sync();
  }

  async sync() {
    for (const def of PERMISSION_CATALOG) {
      const existing = await this.perms.findOne({ where: { code: def.code } });
      if (existing) {
        Object.assign(existing, { module: def.module, label: def.label, description: def.description, sensitive: !!def.sensitive });
        await this.perms.save(existing);
      } else {
        await this.perms.save(this.perms.create({ ...def, sensitive: !!def.sensitive }));
      }
    }
    const allPerms = await this.perms.find({ where: { code: In(ALL_PERMISSION_CODES) } });
    const byCode = new Map(allPerms.map((p) => [p.code, p]));

    for (const def of SYSTEM_ROLES) {
      let role = await this.roles.findOne({ where: { name: def.name }, relations: { permissions: true } });
      if (!role) {
        role = this.roles.create({
          name: def.name,
          displayName: def.displayName,
          description: def.description,
          isSystem: true,
          permissions: def.permissions.map((c) => byCode.get(c)!).filter(Boolean),
        });
        await this.roles.save(role);
        this.logger.log(`Created system role "${def.name}" with ${role.permissions.length} permissions`);
      } else if (def.name === 'owner') {
        const have = new Set(role.permissions.map((p) => p.code));
        const missing = allPerms.filter((p) => !have.has(p.code));
        if (missing.length) {
          role.permissions = [...role.permissions, ...missing];
          await this.roles.save(role);
          this.logger.log(`Owner role granted ${missing.length} new permission(s)`);
        }
      }
    }
  }
}
