
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt, IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateSaleItemDto {
  @IsUUID()
  productId: string;

  @Type(() => Number)
  @IsInt({ message: 'Quantity must be a whole number.' })
  @Min(1)
  quantity: number;
}

export class CreateSaleDto {
  @IsUUID()
  customerId: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateSaleItemDto)
  items: CreateSaleItemDto[];

  // Discount type: fixed amount or percentage
  @IsOptional()
  @IsIn(['amount', 'percentage'])
  discountType?: 'amount' | 'percentage';

  // Optional manager-approved discount request for staff without direct discount permission.
  @IsOptional()
  @IsUUID()
  approvalRequestId?: string;

  // Discount value
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  discount?: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  paidAmount: number;

  @IsOptional()
  @IsIn(['cash', 'online', 'jazzcash_manual'])
  paymentMethod?: 'cash' | 'online' | 'jazzcash_manual';

  @IsOptional()
  @IsString()
  paymentReference?: string;

  @IsOptional()
  @IsBoolean()
  paymentVerified?: boolean;

  @IsOptional()
  @IsString()
  notes?: string;
}
