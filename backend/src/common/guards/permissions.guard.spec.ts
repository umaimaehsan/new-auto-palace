import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from './permissions.guard';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';

function ctx(user: any): ExecutionContext {
  const req = { user, method: 'GET', originalUrl: '/api/x', headers: {}, ip: '1.1.1.1' };
  return {
    getHandler: () => ({}), getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe('PermissionsGuard', () => {
  const audit = { log: jest.fn() };
  const make = (required?: string[]) => {
    const reflector = { getAllAndOverride: jest.fn((key: string) => (key === PERMISSIONS_KEY ? required : undefined)) } as unknown as Reflector;
    return new PermissionsGuard(reflector, audit as any);
  };
  beforeEach(() => audit.log.mockClear());

  it('allows when the route needs no permission', async () => {
    await expect(make(undefined).canActivate(ctx({ permissions: [] }))).resolves.toBe(true);
  });
  it('allows when the user holds every required permission', async () => {
    await expect(make(['a', 'b']).canActivate(ctx({ permissions: ['a', 'b', 'c'] }))).resolves.toBe(true);
    expect(audit.log).not.toHaveBeenCalled();
  });
  it('denies + audits when a permission is missing', async () => {
    await expect(make(['a', 'b']).canActivate(ctx({ permissions: ['a'] }))).rejects.toBeInstanceOf(ForbiddenException);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'ACCESS_DENIED', outcome: 'denied' }));
  });
});
