import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { AuditService } from '../../audit/audit.service';
import { actorFromRequest } from '../decorators/current-user.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly audit: AuditService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const roles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!roles?.length) return true;
    const req = ctx.switchToHttp().getRequest();
    if (req.user && roles.includes(req.user.roleName)) return true;

    await this.audit.log({
      actor: actorFromRequest(req),
      action: 'ACCESS_DENIED',
      entityType: 'route',
      entityLabel: `${req.method} ${req.originalUrl?.split('?')[0]}`,
      outcome: 'denied',
      details: { requiredRoles: roles },
    });
    throw new ForbiddenException('Your role is not allowed to perform this action.');
  }
}
