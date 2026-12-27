import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'allowed_roles';
/** Route is limited to the listed role names (e.g. 'owner'). Enforced by RolesGuard. */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
