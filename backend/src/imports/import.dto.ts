import { ArrayMaxSize, ArrayMinSize, IsArray, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

export class ImportRowsDto {
  @IsOptional() @IsString() @MaxLength(160)
  fileName?: string;

  // Each row uses fixed field names (name, sku, category, salePrice ...). The screen maps CSV columns to them.
  @IsArray() @ArrayMinSize(1, { message: 'The file has no rows.' }) @ArrayMaxSize(2000, { message: 'Maximum 2000 rows per import.' })
  @IsObject({ each: true })
  rows: Record<string, any>[];
}
