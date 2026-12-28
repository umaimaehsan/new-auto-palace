import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateProductDto, UpdateProductDto } from '../products/products.dto';
import { PurchaseItemDto } from '../purchases/purchases.dto';
import { CreateSaleItemDto } from '../sales/sales.dto';
import { CreateSalesReturnItemDto } from '../sales/sales-return.dto';
import { AdjustStockDto } from './stock.dto';

describe('Whole quantities', () => {
  const cases: [new () => object, string][] = [
    [CreateProductDto, 'openingStock'], [CreateProductDto, 'minimumStock'], [UpdateProductDto, 'minimumStock'],
    [PurchaseItemDto, 'quantity'], [CreateSaleItemDto, 'quantity'],
    [CreateSalesReturnItemDto, 'quantity'], [AdjustStockDto, 'quantity'],
  ];
  for (const [dto, field] of cases) {
    it(`${dto.name}.${field} accepts integers only`, () => {
      const invalid = (n: string | number) => validateSync(plainToInstance(dto, { [field]: n })).some(e => e.property === field);
      expect(invalid(1.5)).toBe(true);
      expect(invalid('0.001')).toBe(true);
      expect(invalid(-1)).toBe(true);
      expect(invalid('12')).toBe(false);
    });
  }
});
