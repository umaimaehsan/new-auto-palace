import { PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { IsDateOnly } from '../common/dto/date-only.decorator';
import { PAYMENT_METHODS } from '../suppliers/supplier.entities';
import { PURCHASE_STATUSES } from './purchase.entities';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const money = { maxDecimalPlaces: 2 };

export class PurchaseItemDto {
  @IsUUID('4', { message: 'Select a product for every line.' })
  productId: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 }, { message: 'Quantity must be a number.' }) @Min(0.001, { message: 'Quantity must be more than 0.' }) @Max(1_000_000)
  quantity: number;

  @Type(() => Number)
  @IsNumber(money, { message: 'Unit cost must be a number.' }) @Min(0, { message: 'Unit cost cannot be negative.' }) @Max(100_000_000)
  unitCost: number;
}

// The client sends only quantities and unit costs. Line totals, subtotal and total are worked out by the server.
export class CreatePurchaseDto {
  @IsUUID('4', { message: 'Select a supplier.' })
  supplierId: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(60) supplierInvoiceNo?: string;
  @IsOptional() @IsDateOnly() purchaseDate?: string;

  @IsArray() @ArrayMinSize(1, { message: 'Add at least one item.' }) @ArrayMaxSize(100)
  @ValidateNested({ each: true }) @Type(() => PurchaseItemDto)
  items: PurchaseItemDto[];

  @IsOptional() @Type(() => Number) @IsNumber(money) @Min(0) @Max(1_000_000_000) discount?: number;
  @IsOptional() @Type(() => Number) @IsNumber(money) @Min(0) @Max(1_000_000_000) freight?: number;

  // Paid to the supplier at the time of posting (0 = all on credit)
  @IsOptional() @Type(() => Number) @IsNumber(money) @Min(0) @Max(1_000_000_000) paidAmount?: number;
  @IsOptional() @IsIn([...PAYMENT_METHODS], { message: 'Payment method must be cash, bank, JazzCash or Easypaisa.' }) paymentMethod?: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(500) notes?: string;
}

export class UpdatePurchaseDto extends PartialType(CreatePurchaseDto) {}

export class CancelPurchaseDto {
  @Transform(trim)
  @IsString() @MinLength(5, { message: 'Write a reason of at least 5 characters.' }) @MaxLength(300)
  reason: string;
}

export class QueryPurchasesDto extends PaginationDto {
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  @IsOptional() @IsUUID() supplierId?: string;
  @IsOptional() @IsIn([...PURCHASE_STATUSES]) status?: string;
  // unpaid | partial | paid, or 'due' = unpaid + partial
  @IsOptional() @IsIn(['unpaid', 'partial', 'paid', 'due']) payment?: string;
  @IsOptional() @IsDateOnly() from?: string;
  @IsOptional() @IsDateOnly() to?: string;
}
