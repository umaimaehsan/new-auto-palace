import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProductsModule } from '../products/products.module';
import { CustomersModule } from '../customers/customers.module';
import { SuppliersModule } from '../suppliers/suppliers.module';
import { SALES_ENTITIES } from '../sales/sales.entities';
import { SALES_RETURN_ENTITIES } from '../sales/sales-return.entity';
import { DashboardTask } from './dashboard-task.entity';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([DashboardTask, ...SALES_ENTITIES, ...SALES_RETURN_ENTITIES]),
    ProductsModule,
    CustomersModule,
    SuppliersModule,
  ],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
