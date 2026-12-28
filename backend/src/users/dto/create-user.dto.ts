import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import { WORKSTATION_IDS } from '../../auth/workstations';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const lower = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);
const emptyToUndef = ({ value }: { value: unknown }) => (value === '' ? undefined : typeof value === 'string' ? value.trim() : value);

export const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,64}$/;
export const PASSWORD_MESSAGE = 'Password must be 8-64 characters and contain at least one letter and one number.';

export class CreateUserDto {
  @Transform(trim)
  @IsString() @IsNotEmpty() @MinLength(2) @MaxLength(100)
  fullName: string;

  @Transform(lower)
  @Matches(/^[a-z0-9._-]{3,30}$/, { message: 'Username must be 3-30 characters: lowercase letters, digits, dot, dash or underscore.' })
  username: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() || null : value)
  @IsOptional() @IsEmail({}, { message: 'Enter a valid email address.' }) @MaxLength(120)
  email?: string | null;

  @Transform(emptyToUndef)
  @IsOptional() @Matches(/^\+?[0-9][0-9\s-]{6,19}$/, { message: 'Enter a valid phone number, e.g. +92 300 1234567.' })
  phone?: string | null;

  @Transform(emptyToUndef)
  @IsOptional() @IsString() @MaxLength(20)
  employeeCode?: string | null;

  @IsUUID('4', { message: 'Select a valid role.' })
  roleId: string;

  @Transform(emptyToUndef)
  @IsOptional() @IsIn(WORKSTATION_IDS, { message: 'Select a valid workstation.' })
  assignedWorkstation?: string | null;

  @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE })
  password: string;

  @IsOptional() @IsBoolean()
  mustChangePassword?: boolean = true;
}
