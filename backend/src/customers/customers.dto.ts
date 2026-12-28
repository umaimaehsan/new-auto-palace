import { OmitType, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsEmail, IsIn, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { IsDateOnly } from '../common/dto/date-only.decorator';
import { CUSTOMER_LEDGER_TYPES, CUSTOMER_PAYMENT_METHODS, CUSTOMER_TYPES } from './customer.entities';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const money = { maxDecimalPlaces: 2 };

// Saves every phone number in ONE format, so "0300-1234567", "0300 1234567" and "+92 300 1234567"
// are recognised as the same person: digits only, starting with 0 (e.g. 03001234567).
export function normalizePhone(value: unknown) {
  if (typeof value !== 'string') return value;
  let digits = value.replace(/[\s\-()]/g, '');
  if (digits.startsWith('+92')) digits = `0${digits.slice(3)}`;
  else if (digits.startsWith('0092')) digits = `0${digits.slice(4)}`;
  else if (/^92\d{10}$/.test(digits)) digits = `0${digits.slice(2)}`;
  return digits;
}

export class CreateCustomerDto {
  @Transform(trim)
  @IsString() @MinLength(2, { message: 'Customer name must be at least 2 characters.' }) @MaxLength(160)
  name: string;

  // Optional, but when given it must be a Pakistani number and it must be unique.
  @IsOptional() @Transform(({ value }) => (value === '' ? undefined : normalizePhone(value)))
  @Matches(/^0\d{9,10}$/, { message: 'Enter a valid Pakistani phone number, e.g. 0300-1234567 or +92 300 1234567.' })
  phone?: string | null;

  @IsOptional() @Transform(trim) @IsEmail({}, { message: 'Enter a valid email address.' }) @MaxLength(254)
  email?: string | null;

  @IsIn([...CUSTOMER_TYPES], { message: 'Customer type must be retail, workshop or wholesale.' })
  customerType: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(80) city?: string | null;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(300) address?: string | null;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(500) notes?: string | null;

  // Needs the "Set credit limit" permission (checked in the service)
  @IsOptional() @Type(() => Number) @IsNumber(money, { message: 'Credit limit must be a number.' }) @Min(0) @Max(1_000_000_000)
  creditLimit?: number;

  // What the customer already owes when we start using the system. Only on create.
  @IsOptional() @Type(() => Number) @IsNumber(money, { message: 'Opening balance must be a number.' }) @Min(0) @Max(1_000_000_000)
  openingBalance?: number;
}

// The opening balance is a ledger row, so it can never be edited here.
export class UpdateCustomerDto extends PartialType(OmitType(CreateCustomerDto, ['openingBalance'] as const)) {}

export class QueryCustomersDto extends PaginationDto {
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  @IsOptional() @IsIn([...CUSTOMER_TYPES]) customerType?: string;
  @IsOptional() @IsIn(['active', 'inactive']) status?: 'active' | 'inactive';
  // 'true' = only customers who owe us money
  @IsOptional() @IsIn(['true']) hasBalance?: 'true';
  // 'true' = only customers who owe more than their credit limit
  @IsOptional() @IsIn(['true']) overLimit?: 'true';
}

export class ReceivePaymentDto {
  @Type(() => Number)
  @IsNumber(money, { message: 'Amount must be a number.' }) @Min(0.01, { message: 'Amount must be more than 0.' }) @Max(1_000_000_000)
  amount: number;

  @IsIn([...CUSTOMER_PAYMENT_METHODS], { message: 'Payment method must be cash or online.' })
  method: string;

  @IsOptional() @IsDateOnly() paymentDate?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(80) reference?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(300) note?: string;
}

export class QueryCustomerLedgerDto extends PaginationDto {
  @IsOptional() @IsDateOnly() from?: string;
  @IsOptional() @IsDateOnly() to?: string;
  @IsOptional() @IsIn([...CUSTOMER_LEDGER_TYPES]) type?: string;
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  // 'desc' = newest first (used for the "recent activity" box)
  @IsOptional() @IsIn(['asc', 'desc']) order?: 'asc' | 'desc';
}
