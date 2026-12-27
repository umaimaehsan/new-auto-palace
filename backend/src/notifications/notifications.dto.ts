import { Type } from 'class-transformer';
import { IsIn, IsNotEmpty, IsObject, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';

class PushKeysDto {
  @IsString() @IsNotEmpty() @MaxLength(200) p256dh: string;
  @IsString() @IsNotEmpty() @MaxLength(100) auth: string;
}

export class SubscribeDto {
  @IsString() @IsNotEmpty() @MaxLength(1000) endpoint: string;
  @IsObject() @ValidateNested() @Type(() => PushKeysDto) keys: PushKeysDto;
  @IsOptional() @IsIn(['en', 'ur']) lang?: string;
}

export class UnsubscribeDto {
  @IsString() @IsNotEmpty() @MaxLength(1000) endpoint: string;
}
