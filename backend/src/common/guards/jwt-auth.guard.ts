import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Request } from 'express';
import { ALLOW_MUST_CHANGE_KEY, IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { User } from '../../users/user.entity';
import { AuthenticatedUser } from '../interfaces/authenticated-user';

export interface JwtPayload {
  sub: string;
  tv: number;
}

/**
 * Global guard: every route needs a valid JWT unless marked @Public().
 * The user is re-loaded on every request so disabling an account, resetting a password,
 * logging out, or editing a role's permissions takes effect immediately (no stale tokens).
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const header = req.headers.authorization ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException('Authentication required. Please sign in.');

    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Your session is invalid or has expired. Please sign in again.');
    }

    const user = await this.users.findOne({
      where: { id: payload.sub },
      relations: { role: { permissions: true } },
    });
    if (!user || user.status !== 'active' || user.tokenVersion !== payload.tv) {
      throw new UnauthorizedException('Your session is no longer valid. Please sign in again.');
    }

    req.user = {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      roleId: user.roleId,
      roleName: user.role.name,
      roleDisplayName: user.role.displayName,
      permissions: user.role.permissions.map((p) => p.code),
      mustChangePassword: user.mustChangePassword,
    };

    if (user.mustChangePassword && !this.reflector.getAllAndOverride<boolean>(ALLOW_MUST_CHANGE_KEY, targets)) {
      throw new ForbiddenException({
        message: 'You must change your temporary password before continuing.',
        code: 'PASSWORD_CHANGE_REQUIRED',
      });
    }
    return true;
  }
}
