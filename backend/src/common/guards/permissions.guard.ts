import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { AuditService } from '../../audit/audit.service';
import { actorFromRequest } from '../decorators/current-user.decorator';

/**
 * Enforces granular permissions on the API (SRS 4.5 / AC-10). A denied attempt is logged as
 * ACCESS_DENIED (outcome 'denied') - it never produces a success entry and never touches data.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly audit: AuditService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!required?.length) return true;
    const req = ctx.switchToHttp().getRequest();
    const granted: string[] = req.user?.permissions ?? [];
    if (required.every((p) => granted.includes(p))) return true;

    await this.audit.log({
      actor: actorFromRequest(req),
      action: 'ACCESS_DENIED',
      entityType: 'route',
      entityLabel: `${req.method} ${req.originalUrl?.split('?')[0]}`,
      outcome: 'denied',
      details: { requiredPermissions: required },
    });
    throw new ForbiddenException('You do not have permission to perform this action.');
  }
}
