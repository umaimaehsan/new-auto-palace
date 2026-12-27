import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

import { Type } from 'class-transformer';

export class CreateSalesReturnItemDto {
  @IsUUID()
  saleItemId: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  quantity: number;
}

export class CreateSalesReturnDto {
  @IsUUID()
  saleId: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateSalesReturnItemDto)
  items: CreateSalesReturnItemDto[];

  @IsIn(['cash', 'online', 'customer_credit'])
  refundMethod: 'cash' | 'online' | 'customer_credit';

  @IsOptional()
  @IsString()
  @MaxLength(100)
  refundReference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}