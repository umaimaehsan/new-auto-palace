import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ImportBatch } from './import-batch.entity';
import { PRODUCT_ENTITIES } from '../products/product.entities';
import { CATALOG_ENTITIES } from '../catalog/catalog.entities';
import { ImportService } from './import.service';
import { ImportController } from './import.controller';
import { StockModule } from '../stock/stock.module';

@Module({
  imports: [TypeOrmModule.forFeature([ImportBatch, ...PRODUCT_ENTITIES, ...CATALOG_ENTITIES]), StockModule],
  controllers: [ImportController],
  providers: [ImportService],
})
export class ImportModule {}
