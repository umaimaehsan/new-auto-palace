import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { DataSource, EntityManager, IsNull, Raw, Repository } from 'typeorm';
import { PasswordResetToken } from '../auth/password-reset-token.entity';
import { User } from './user.entity';
import { Role } from '../rbac/role.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { QueryUsersDto } from './dto/user-misc.dto';
import { AuditService } from '../audit/audit.service';
import { diffForAudit } from '../audit/audit.sanitizer';
import { AuthenticatedUser, RequestActor } from '../common/interfaces/authenticated-user';
import { buildMeta } from '../common/utils/paginate';

export function toUserResponse(u: User) {
  return {
    id: u.id,
    fullName: u.fullName,
    username: u.username,
    email: u.email,
    phone: u.phone,
    employeeCode: u.employeeCode,
    status: u.deletedAt ? 'archived' : u.status,
    mustChangePassword: u.mustChangePassword,
    assignedWorkstation: u.assignedWorkstation,
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    deletedAt: u.deletedAt,
    role: u.role ? { id: u.role.id, name: u.role.name, displayName: u.role.displayName } : undefined,
    roleId: u.roleId,
  };
}

@Injectable()
export class UsersService {
  private readonly rounds: number;

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly audit: AuditService,
    config: ConfigService,
  ) {
    this.rounds = Number(config.get('BCRYPT_ROUNDS') ?? 10);
  }

  // ---------------------------------------------------------------- READ
  async findAll(q: QueryUsersDto) {
    const qb = this.users.createQueryBuilder('u').leftJoinAndSelect('u.role', 'role').orderBy('u.createdAt', 'ASC');
    if (q.status === 'archived') qb.withDeleted().andWhere('u.deletedAt IS NOT NULL');
    else if (q.status) qb.andWhere('u.status = :status', { status: q.status });
    if (q.roleId) qb.andWhere('u.roleId = :roleId', { roleId: q.roleId });
    if (q.q) {
      qb.andWhere(
        '(u.fullName ILIKE :q OR u.username ILIKE :q OR u.email ILIKE :q OR u.phone ILIKE :q OR u.employeeCode ILIKE :q)',
        { q: `%${q.q}%` },
      );
    }
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const [rows, total] = await qb.skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items: rows.map(toUserResponse), meta: buildMeta(total, page, limit) };
  }

  async stats() {
    const total = await this.users.count();
    const active = await this.users.count({ where: { status: 'active' } });
    const disabled = await this.users.count({ where: { status: 'disabled' } });
    const archived = await this.users.count({ withDeleted: true, where: {} }).then((all) => all - total);
    const roles = await this.roles.count();
    return { total, active, disabled, archived, roles };
  }

  async findOne(id: string) {
    const user = await this.users.findOne({ where: { id }, relations: { role: true }, withDeleted: true });
    if (!user) throw new NotFoundException('User not found.');
    return user;
  }

  async usernameAvailable(username: string) {
    const exists = await this.users.exists({ where: { username: username.toLowerCase() }, withDeleted: true });
    return { username: username.toLowerCase(), available: !exists };
  }

  // ---------------------------------------------------------------- CREATE
  async create(dto: CreateUserDto, actor: RequestActor, actingUser: AuthenticatedUser) {
    const role = await this.roles.findOne({ where: { id: dto.roleId } });
    if (!role) throw new BadRequestException('Selected role does not exist.');
    this.assertCanAssignRole(actingUser, role.name);
    await this.assertUnique(dto.username, dto.email);

    const passwordHash = await bcrypt.hash(dto.password, this.rounds);
    const saved = await this.ds.transaction(async (em) => {
      const user = await em.save(
        User,
        em.create(User, {
          fullName: dto.fullName,
          username: dto.username,
          email: dto.email ?? null,
          phone: dto.phone ?? null,
          employeeCode: dto.employeeCode ?? null,
          roleId: role.id,
          assignedWorkstation: dto.assignedWorkstation ?? null,
          mustChangePassword: dto.mustChangePassword ?? true,
          passwordHash,
        }),
      );
      await this.audit.log(
        {
          actor,
          action: 'CREATE',
          entityType: 'user',
          entityId: user.id,
          entityLabel: user.username,
          details: { fullName: user.fullName, role: role.name, email: user.email, workstation: user.assignedWorkstation },
        },
        em,
      );
      return user;
    });
    return toUserResponse(await this.findOne(saved.id));
  }

  // ---------------------------------------------------------------- UPDATE
  async update(id: string, dto: UpdateUserDto, actor: RequestActor, actingUser: AuthenticatedUser) {
    const user = await this.findOne(id);
    if (user.deletedAt) throw new BadRequestException('Archived users cannot be edited.');
    this.assertCanManageTarget(actingUser, user);

    if (dto.roleId && dto.roleId !== user.roleId) {
      if (user.id === actingUser.id) throw new ForbiddenException('You cannot change your own role.');
      const role = await this.roles.findOne({ where: { id: dto.roleId } });
      if (!role) throw new BadRequestException('Selected role does not exist.');
      this.assertCanAssignRole(actingUser, role.name);
      if (user.role.name === 'owner') await this.assertNotLastOwner(user.id);
    }
    if (dto.email && dto.email !== user.email) await this.assertUnique(undefined, dto.email, user.id);

    const before = { fullName: user.fullName, email: user.email, phone: user.phone, employeeCode: user.employeeCode, roleId: user.roleId, workstation: user.assignedWorkstation };
    const next = {
      fullName: dto.fullName ?? user.fullName,
      email: dto.email !== undefined ? dto.email : user.email,
      phone: dto.phone !== undefined ? dto.phone : user.phone,
      employeeCode: dto.employeeCode !== undefined ? dto.employeeCode : user.employeeCode,
      roleId: dto.roleId ?? user.roleId,
      workstation: dto.assignedWorkstation !== undefined ? dto.assignedWorkstation : user.assignedWorkstation,
    };

    await this.ds.transaction(async (em) => {
      await em.update(User, user.id, {
        fullName: next.fullName, email: next.email, phone: next.phone, employeeCode: next.employeeCode,
        roleId: next.roleId, assignedWorkstation: next.workstation,
        ...(next.roleId !== user.roleId || next.email !== user.email ? { tokenVersion: () => '"token_version" + 1' } : {}),
      } as any);
      if (next.email !== user.email) await em.update(PasswordResetToken, { userId: user.id, usedAt: IsNull() }, { usedAt: new Date() });
      await this.audit.log(
        { actor, action: 'UPDATE', entityType: 'user', entityId: user.id, entityLabel: user.username, details: { changes: diffForAudit(before, next) } },
        em,
      );
    });
    return toUserResponse(await this.findOne(id));
  }

  // ---------------------------------------------------------------- STATUS / PASSWORD / DELETE
  async setStatus(id: string, status: 'active' | 'disabled', actor: RequestActor, actingUser: AuthenticatedUser) {
    const user = await this.findOne(id);
    if (user.deletedAt) throw new BadRequestException('Archived users cannot be changed.');
    this.assertCanManageTarget(actingUser, user);
    if (user.id === actingUser.id) throw new ForbiddenException('You cannot disable your own account.');
    if (user.status === status) return toUserResponse(user);
    if (status === 'disabled' && user.role.name === 'owner') await this.assertNotLastOwner(user.id);

    await this.ds.transaction(async (em) => {
      await em.update(User, user.id, { status, ...(status === 'disabled' ? { tokenVersion: () => '"token_version" + 1' } : {}) } as any);
      await this.audit.log(
        { actor, action: status === 'disabled' ? 'DISABLE' : 'ENABLE', entityType: 'user', entityId: user.id, entityLabel: user.username, details: { from: user.status, to: status } },
        em,
      );
    });
    return toUserResponse(await this.findOne(id));
  }

  async resetPassword(id: string, password: string, mustChange: boolean, actor: RequestActor, actingUser: AuthenticatedUser) {
    const user = await this.findOne(id);
    if (user.deletedAt) throw new BadRequestException('Archived users cannot be changed.');
    this.assertCanManageTarget(actingUser, user);
    const passwordHash = await bcrypt.hash(password, this.rounds);
    await this.ds.transaction(async (em) => {
      await em.update(User, user.id, { passwordHash, mustChangePassword: mustChange, tokenVersion: () => '"token_version" + 1' } as any);
      // The new password itself is NEVER written to the log.
      await this.audit.log(
        { actor, action: 'PASSWORD_RESET', entityType: 'user', entityId: user.id, entityLabel: user.username, details: { forceChangeOnNextLogin: mustChange } },
        em,
      );
    });
    return { message: `Password reset for ${user.username}. All their active sessions were signed out.` };
  }

  /** DELETE = archive (soft delete). History, invoices and audit rows keep pointing to the user (SRS 3.7). */
  async remove(id: string, actor: RequestActor, actingUser: AuthenticatedUser) {
    const user = await this.findOne(id);
    if (user.deletedAt) throw new BadRequestException('User is already archived.');
    this.assertCanManageTarget(actingUser, user);
    if (user.id === actingUser.id) throw new ForbiddenException('You cannot archive your own account.');
    if (user.role.name === 'owner') await this.assertNotLastOwner(user.id);

    await this.ds.transaction(async (em) => {
      await em.update(User, user.id, { status: 'disabled', tokenVersion: () => '"token_version" + 1' } as any);
      await em.softDelete(User, user.id);
      await this.audit.log(
        { actor, action: 'DELETE', entityType: 'user', entityId: user.id, entityLabel: user.username, details: { archived: true, role: user.role.name } },
        em,
      );
    });
    return { message: `User ${user.username} was archived.` };
  }

  // ---------------------------------------------------------------- RULES
  private async assertUnique(username?: string, email?: string | null, exceptId?: string) {
    if (username) {
      const clash = await this.users.findOne({ where: { username }, withDeleted: true });
      if (clash && clash.id !== exceptId) throw new ConflictException(`Username "${username}" is already taken.`);
    }
    if (email) {
      const clash = await this.users.findOne({ where: { email: Raw((alias) => `LOWER(${alias}) = :email`, { email: email.toLowerCase() }) }, withDeleted: true });
      if (clash && clash.id !== exceptId) throw new ConflictException(`Email "${email}" is already used by another account.`);
    }
  }

  /** Only an Owner may hand out or take away the Owner role (privilege-escalation guard). */
  private assertCanAssignRole(actingUser: AuthenticatedUser, targetRoleName: string) {
    if (targetRoleName === 'owner' && actingUser.roleName !== 'owner') {
      throw new ForbiddenException('Only an Owner can assign the Owner role.');
    }
  }

  private assertCanManageTarget(actingUser: AuthenticatedUser, target: User) {
    if (target.role.name === 'owner' && actingUser.roleName !== 'owner') {
      throw new ForbiddenException('Only an Owner can modify an Owner account.');
    }
  }

  private async assertNotLastOwner(userId: string, em?: EntityManager) {
    const repo = (em ?? this.ds.manager).getRepository(User);
    const owners = await repo
      .createQueryBuilder('u')
      .innerJoin('u.role', 'r')
      .where('r.name = :n', { n: 'owner' })
      .andWhere("u.status = 'active'")
      .andWhere('u.id != :id', { id: userId })
      .getCount();
    if (owners === 0) throw new BadRequestException('At least one active Owner account must always remain.');
  }
}
