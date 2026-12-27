import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SUPPLIER_ENTITIES } from './supplier.entities';
import { SuppliersService } from './suppliers.service';
import { SupplierLedgerService } from './supplier-ledger.service';
import { SuppliersController } from './suppliers.controller';

@Module({
  imports: [TypeOrmModule.forFeature(SUPPLIER_ENTITIES)],
  controllers: [SuppliersController],
  providers: [SuppliersService, SupplierLedgerService],
  exports: [SupplierLedgerService, TypeOrmModule],
})
export class SuppliersModule {}
