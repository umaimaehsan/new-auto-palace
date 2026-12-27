import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CUSTOMER_ENTITIES } from './customer.entities';
import { CustomersService } from './customers.service';
import { CustomerLedgerService } from './customer-ledger.service';
import { CustomersController } from './customers.controller';

// CustomerLedgerService is exported: Module 5 (POS) posts credit sales through it.
@Module({
  imports: [TypeOrmModule.forFeature(CUSTOMER_ENTITIES)],
  controllers: [CustomersController],
  providers: [CustomersService, CustomerLedgerService],
  exports: [CustomerLedgerService, TypeOrmModule],
})
export class CustomersModule {}
