import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateUserDto } from './create-user.dto';

/** Username and password are intentionally not editable here (use reset-password for passwords). */
export class UpdateUserDto extends PartialType(OmitType(CreateUserDto, ['username', 'password', 'mustChangePassword'] as const)) {}
