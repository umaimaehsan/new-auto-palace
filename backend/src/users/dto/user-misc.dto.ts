import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { PASSWORD_MESSAGE, PASSWORD_RULE } from './create-user.dto';

export class QueryUsersDto extends PaginationDto {
  @IsOptional() @IsString() @MaxLength(80)
  q?: string;

  @IsOptional() @IsUUID()
  roleId?: string;

  @IsOptional() @IsIn(['active', 'disabled', 'archived'])
  status?: 'active' | 'disabled' | 'archived';
}

export class SetStatusDto {
  @IsIn(['active', 'disabled'], { message: 'Status must be "active" or "disabled".' })
  status: 'active' | 'disabled';
}

export class ResetPasswordDto {
  @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE })
  password: string;

  @IsOptional() @Transform(({ value }) => value === true || value === 'true') @IsBoolean()
  mustChangePassword?: boolean = true;
}
