import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'is_public';
/** Skips JwtAuthGuard (login, health, workstation list). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const ALLOW_MUST_CHANGE_KEY = 'allow_must_change_password';
/** Lets a user with a temporary password reach this route (change-password, me, logout). */
export const AllowMustChangePassword = () => SetMetadata(ALLOW_MUST_CHANGE_KEY, true);
