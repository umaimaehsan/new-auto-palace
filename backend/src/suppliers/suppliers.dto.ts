import { OmitType, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { Type } from 'class-transformer';
import { IsIn, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { IsDateOnly } from '../common/dto/date-only.decorator';
import { LEDGER_TYPES, PAYMENT_METHODS } from './supplier.entities';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const money = { maxDecimalPlaces: 2 };

export class CreateSupplierDto {
  @Transform(trim)
  @IsString() @MinLength(2, { message: 'Supplier name must be at least 2 characters.' }) @MaxLength(160)
  name: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(120)
  contactPerson?: string;

  @Transform(trim)
  @Matches(/^[0-9+()\-\s]{7,20}$/, { message: 'Enter a valid phone number (digits, +, - and spaces).' })
  phone: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(80) city?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(300) address?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(500) notes?: string;

  // Amount we already owe this supplier when we start using the system. Only set on create.
  @IsOptional() @Type(() => Number) @IsNumber(money, { message: 'Opening balance must be a number.' }) @Min(0) @Max(1_000_000_000)
  openingBalance?: number;
}

// The opening balance is a ledger row, so it can never be edited here.
export class UpdateSupplierDto extends PartialType(OmitType(CreateSupplierDto, ['openingBalance'] as const)) {}

export class QuerySuppliersDto extends PaginationDto {
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  @IsOptional() @IsIn(['active', 'inactive']) status?: 'active' | 'inactive';
  // 'true' = only suppliers we still owe money to
  @IsOptional() @IsIn(['true']) hasBalance?: 'true';
}

export class RecordPaymentDto {
  @Type(() => Number)
  @IsNumber(money, { message: 'Amount must be a number.' }) @Min(0.01, { message: 'Amount must be more than 0.' }) @Max(1_000_000_000)
  amount: number;

  @IsIn([...PAYMENT_METHODS], { message: 'Payment method must be cash, bank, JazzCash or Easypaisa.' })
  method: string;

  @IsOptional() @IsDateOnly() paymentDate?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(80) reference?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(300) note?: string;

  // Pay against one purchase bill (optional)
  @IsOptional() @IsUUID('4') purchaseId?: string;
}

export class QueryLedgerDto extends PaginationDto {
  @IsOptional() @IsDateOnly() from?: string;
  @IsOptional() @IsDateOnly() to?: string;
  @IsOptional() @IsIn([...LEDGER_TYPES]) type?: string;
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  // 'desc' = newest first (used for the "recent activity" box)
  @IsOptional() @IsIn(['asc', 'desc']) order?: 'asc' | 'desc';
}
