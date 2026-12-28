
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { SALES_ENTITIES } from './sales.entities';
import { SALES_RETURN_ENTITIES } from './sales-return.entity';

import { SalesService } from './sales.service';
import { SalesController } from './sales.controller';

import { SalesReturnsService } from './sales-returns.service';
import { SalesReturnsController } from './sales-returns.controller';

import { StockModule } from '../stock/stock.module';
import { CustomersModule } from '../customers/customers.module';
import { AuditModule } from '../audit/audit.module';
import { BusinessInsightsModule } from '../business-insights/business-insights.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ...SALES_ENTITIES,
      ...SALES_RETURN_ENTITIES,
    ]),
    StockModule,
    CustomersModule,
    AuditModule,
    BusinessInsightsModule,
  ],
  controllers: [
    SalesController,
    SalesReturnsController,
  ],
  providers: [
    SalesService,
    SalesReturnsService,
  ],
  exports: [
    SalesService,
    SalesReturnsService,
  ],
})
export class SalesModule {}
