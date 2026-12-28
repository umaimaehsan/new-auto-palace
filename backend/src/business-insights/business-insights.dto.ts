import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class CreateDiscountApprovalDto {
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) subtotal: number;
  @IsIn(['amount', 'percentage']) discountType: 'amount' | 'percentage';
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) discountValue: number;
  @IsString() reason: string;
}
export class ReviewDiscountApprovalDto {
  @IsBoolean() approved: boolean;
  @IsOptional() @IsString() note?: string;
}
