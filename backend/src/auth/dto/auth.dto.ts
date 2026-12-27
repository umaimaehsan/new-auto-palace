import { Transform } from 'class-transformer';
import { IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { PASSWORD_MESSAGE, PASSWORD_RULE } from '../../users/dto/create-user.dto';
import { WORKSTATION_IDS } from '../workstations';

export class LoginDto {
  /** Username, staff ID or email. */
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsString() @IsNotEmpty({ message: 'Username or email is required.' }) @MaxLength(120)
  identifier: string;

  @IsString() @IsNotEmpty({ message: 'Password is required.' }) @MaxLength(100)
  password: string;

  @IsOptional() @IsIn(WORKSTATION_IDS, { message: 'Select a valid workstation.' })
  workstation?: string;
}

export class ChangePasswordDto {
  @IsString() @IsNotEmpty({ message: 'Current password is required.' }) @MaxLength(100)
  currentPassword: string;

  @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE })
  newPassword: string;
}

export class ForgotPasswordDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsString() @IsNotEmpty({ message: 'Username or email is required.' }) @MaxLength(120)
  identifier: string;
}

export class ResetWithTokenDto {
  @Matches(/^[a-f0-9]{64}$/, { message: 'This reset link is not valid or has expired. Please ask for a new one.' })
  token: string;

  @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE })
  password: string;
}
