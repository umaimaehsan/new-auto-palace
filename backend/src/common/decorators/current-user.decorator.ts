import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';
import { AuthenticatedUser, RequestActor } from '../interfaces/authenticated-user';

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthenticatedUser => {
  return ctx.switchToHttp().getRequest().user;
});

export function actorFromRequest(req: Request & { user?: AuthenticatedUser }): RequestActor {
  const ws = req.headers['x-workstation'];
  return {
    id: req.user?.id ?? null,
    username: req.user?.username ?? null,
    roleName: req.user?.roleName ?? null,
    ip: req.ip ?? null,
    workstation: typeof ws === 'string' ? ws.slice(0, 40) : null,
  };
}

/** Injects { id, username, roleName, ip, workstation } for audit logging. */
export const Actor = createParamDecorator((_: unknown, ctx: ExecutionContext): RequestActor => {
  return actorFromRequest(ctx.switchToHttp().getRequest());
});
