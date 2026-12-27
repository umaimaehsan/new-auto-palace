import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PRODUCT_ENTITIES } from './product.entities';
import { CATALOG_ENTITIES } from '../catalog/catalog.entities';
import { ProductsService } from './products.service';
import { ProductsController } from './products.controller';
import { StockModule } from '../stock/stock.module';

@Module({
  imports: [TypeOrmModule.forFeature([...PRODUCT_ENTITIES, ...CATALOG_ENTITIES]), StockModule],
  controllers: [ProductsController],
  providers: [ProductsService],
  exports: [ProductsService, TypeOrmModule],
})
export class ProductsModule {}
