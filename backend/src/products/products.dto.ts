import { OmitType, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { QUALITIES } from './product.entities';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const price = { maxDecimalPlaces: 2 };

export class PartNumberDto {
  @Transform(trim)
  @IsString() @IsNotEmpty({ message: 'Part number cannot be empty.' }) @MaxLength(60)
  partNumber: string;

  @IsIn(['OEM', 'Internal', 'Alternate'], { message: 'Part number type must be OEM, Internal or Alternate.' })
  numberType: string;
}

export class CompatibilityDto {
  @IsUUID('4', { message: 'Select a vehicle model for each fitment row.' })
  vehicleModelId: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1950) @Max(2100)
  yearFrom?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1950) @Max(2100)
  yearTo?: number;

  @IsOptional() @IsString() @MaxLength(60) engine?: string;
  @IsOptional() @IsString() @MaxLength(60) variant?: string;
}

export class CreateProductDto {
  @Transform(trim)
  @IsString() @MinLength(2, { message: 'Product name must be at least 2 characters.' }) @MaxLength(160)
  name: string;

  @Transform(trim)
  @Matches(/^[A-Za-z0-9._/-]{2,40}$/, { message: 'SKU: 2-40 letters, digits, dot, dash, slash or underscore.' })
  sku: string;

  @IsUUID('4', { message: 'Select a category.' }) categoryId: string;
  @IsOptional() @IsUUID('4') manufacturerId?: string | null;
  @IsOptional() @IsUUID('4') originId?: string | null;
  @IsUUID('4', { message: 'Select a unit.' }) unitId: string;

  @IsIn(QUALITIES, { message: 'Quality must be Genuine, OEM or Aftermarket.' })
  quality: string;

  @IsOptional() @IsString() @MaxLength(1000) description?: string;

  @Type(() => Number) @IsNumber(price, { message: 'Sale price must be a number.' }) @Min(0)
  salePrice: number;

  @IsOptional() @Type(() => Number) @IsNumber(price) @Min(0) wholesalePrice?: number | null;
  @IsOptional() @Type(() => Number) @IsNumber(price) @Min(0) costPrice?: number;
  @IsOptional() @Type(() => Number) @IsInt({ message: 'Quantity must be a whole number.' }) @Min(0) minimumStock?: number;
  @IsOptional() @IsString() @MaxLength(60) rackLocation?: string;

  @IsOptional() @IsArray() @ArrayMaxSize(10)
  @IsString({ each: true }) @MaxLength(64, { each: true })
  barcodes?: string[];

  @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => PartNumberDto)
  partNumbers?: PartNumberDto[];

  @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => CompatibilityDto)
  compatibilities?: CompatibilityDto[];

  // Only on create. Later stock changes must go through purchases or adjustments.
  @IsOptional() @Type(() => Number) @IsInt({ message: 'Quantity must be a whole number.' }) @Min(0) @Max(1000000)
  openingStock?: number;
}

// SKU is fixed after creation, stock cannot be edited here
export class UpdateProductDto extends PartialType(OmitType(CreateProductDto, ['sku', 'openingStock'] as const)) {}

export class QueryProductsDto extends PaginationDto {
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsUUID() manufacturerId?: string;
  @IsOptional() @IsUUID() vehicleBrandId?: string;
  @IsOptional() @IsUUID() vehicleModelId?: string;
  @IsOptional() @IsIn(QUALITIES) quality?: string;
  @IsOptional() @IsIn(['in', 'low', 'out']) stock?: 'in' | 'low' | 'out';
  @IsOptional() @IsIn(['active', 'inactive']) status?: 'active' | 'inactive';
}

export class SetActiveDto {
  @IsBoolean() isActive: boolean;
}
