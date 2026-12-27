import { Type } from 'class-transformer';
import { IsIn, IsISO8601, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { MOVEMENT_TYPES } from './stock-movement.entity';

export class AdjustStockDto {
  @IsUUID('4', { message: 'Select a product.' })
  productId: string;

  @IsIn(['increase', 'decrease', 'set'], { message: 'Mode must be increase, decrease or set.' })
  mode: 'increase' | 'decrease' | 'set';

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 }, { message: 'Quantity must be a number.' })
  @Min(0) @Max(1000000)
  quantity: number;

  @IsIn(['COUNT_CORRECTION', 'DAMAGE', 'LOSS', 'DATA_ENTRY_FIX'], { message: 'Select a reason.' })
  reasonCode: 'COUNT_CORRECTION' | 'DAMAGE' | 'LOSS' | 'DATA_ENTRY_FIX';

  @IsOptional() @IsString() @MaxLength(300)
  notes?: string;
}

export class QueryMovementsDto extends PaginationDto {
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  @IsOptional() @IsUUID() productId?: string;
  @IsOptional() @IsIn([...MOVEMENT_TYPES]) type?: string;
  @IsOptional() @IsIn(['manual', 'damage']) group?: 'manual' | 'damage';
  @IsOptional() @IsISO8601() from?: string;
  @IsOptional() @IsISO8601() to?: string;
}
