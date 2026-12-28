import { BadRequestException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { DataSource, Repository } from 'typeorm';
import { User } from '../users/user.entity';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser, RequestActor } from '../common/interfaces/authenticated-user';
import { LoginDto, ChangePasswordDto } from './dto/auth.dto';

// Valid bcrypt hash used to keep response time equal when the username does not exist (anti-enumeration).
const DUMMY_HASH = '$2a$10$CwTycUXWue0Thq9StjUM0uJ8.hK8vN0o5n6d6bX4eJq0uQ3Wc0h2y';

@Injectable()
export class AuthService {
  private readonly rounds: number;

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
    config: ConfigService,
  ) {
    this.rounds = Number(config.get('BCRYPT_ROUNDS') ?? 10);
  }

  async login(dto: LoginDto, actor: RequestActor) {
    const matches = await this.users
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .leftJoinAndSelect('u.role', 'role')
      .leftJoinAndSelect('role.permissions', 'perm')
      .where('(u.username = :id OR LOWER(u.email) = :id)', { id: dto.identifier })
      .getMany();
    const user = matches.length === 1 ? matches[0] : undefined;

    const ok = await bcrypt.compare(dto.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) {
      await this.audit.log({
        actor: { ...actor, username: dto.identifier.slice(0, 60) },
        action: 'LOGIN_FAILED',
        entityType: 'auth',
        entityId: user?.id ?? null,
        entityLabel: dto.identifier.slice(0, 60),
        outcome: 'failure',
        details: { reason: 'invalid_credentials' },
      });
      throw new UnauthorizedException('Invalid username or password.');
    }
    if (user.status !== 'active') {
      await this.audit.log({
        actor: { ...actor, id: user.id, username: user.username, roleName: user.role.name },
        action: 'LOGIN_FAILED', entityType: 'auth', entityId: user.id, entityLabel: user.username,
        outcome: 'failure', details: { reason: 'account_disabled' },
      });
      throw new ForbiddenException('This account is disabled. Contact the store owner.');
    }

    const workstation = dto.workstation ?? user.assignedWorkstation ?? null;
    const sessionActor: RequestActor = { ...actor, id: user.id, username: user.username, roleName: user.role.name, workstation };
    await this.ds.transaction(async (em) => {
      await em.update(User, user.id, { lastLoginAt: new Date() });
      await this.audit.log({ actor: sessionActor, action: 'LOGIN', entityType: 'auth', entityId: user.id, entityLabel: user.username }, em);
    });

    const accessToken = await this.jwt.signAsync({ sub: user.id, tv: user.tokenVersion });
    return { accessToken, user: this.sessionUser(user), workstation };
  }

  /** Logout invalidates ALL tokens of the user by bumping token_version (server-side, not just client-side). */
  async logout(user: AuthenticatedUser, actor: RequestActor) {
    await this.ds.transaction(async (em) => {
      await em.update(User, user.id, { tokenVersion: () => '"token_version" + 1' } as any);
      await this.audit.log({ actor, action: 'LOGOUT', entityType: 'auth', entityId: user.id, entityLabel: user.username }, em);
    });
    return { message: 'Signed out successfully.' };
  }

  async me(user: AuthenticatedUser) {
    const u = await this.users.findOne({ where: { id: user.id }, relations: { role: true } });
    if (!u) throw new UnauthorizedException();
    return {
      id: u.id, fullName: u.fullName, username: u.username, email: u.email, phone: u.phone,
      employeeCode: u.employeeCode, assignedWorkstation: u.assignedWorkstation,
      lastLoginAt: u.lastLoginAt, createdAt: u.createdAt, mustChangePassword: u.mustChangePassword,
      role: { id: u.role.id, name: u.role.name, displayName: u.role.displayName },
      permissions: user.permissions,
    };
  }

  async changePassword(user: AuthenticatedUser, dto: ChangePasswordDto, actor: RequestActor) {
    const u = await this.users.createQueryBuilder('u').addSelect('u.passwordHash').where('u.id = :id', { id: user.id }).getOne();
    if (!u || !(await bcrypt.compare(dto.currentPassword, u.passwordHash))) {
      await this.audit.log({ actor, action: 'PASSWORD_CHANGE', entityType: 'user', entityId: user.id, entityLabel: user.username, outcome: 'failure', details: { reason: 'wrong_current_password' } });
      throw new BadRequestException('Current password is incorrect.');
    }
    if (dto.currentPassword === dto.newPassword) throw new BadRequestException('New password must be different from the current password.');

    const passwordHash = await bcrypt.hash(dto.newPassword, this.rounds);
    await this.ds.transaction(async (em) => {
      await em.update(User, user.id, { passwordHash, mustChangePassword: false, tokenVersion: () => '"token_version" + 1' } as any);
      await this.audit.log({ actor, action: 'PASSWORD_CHANGE', entityType: 'user', entityId: user.id, entityLabel: user.username }, em);
    });
    // Old tokens are now void - issue a fresh one so the user stays signed in on this device.
    const fresh = await this.users.findOneOrFail({ where: { id: user.id } });
    const accessToken = await this.jwt.signAsync({ sub: fresh.id, tv: fresh.tokenVersion });
    return { message: 'Password changed successfully.', accessToken };
  }

  private sessionUser(u: User) {
    return {
      id: u.id, fullName: u.fullName, username: u.username, email: u.email, phone: u.phone,
      employeeCode: u.employeeCode, assignedWorkstation: u.assignedWorkstation,
      lastLoginAt: u.lastLoginAt, createdAt: u.createdAt, mustChangePassword: u.mustChangePassword,
      role: { id: u.role.id, name: u.role.name, displayName: u.role.displayName },
      permissions: u.role.permissions.map((p) => p.code).sort(),
    };
  }
}
