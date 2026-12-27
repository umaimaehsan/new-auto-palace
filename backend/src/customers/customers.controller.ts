import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CustomersService } from './customers.service';
import { CreateCustomerDto, QueryCustomerLedgerDto, QueryCustomersDto, ReceivePaymentDto, UpdateCustomerDto } from './customers.dto';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { Actor, CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthenticatedUser, RequestActor } from '../common/interfaces/authenticated-user';
import { P } from '../common/constants/permissions';

@ApiTags('Customers')
@ApiBearerAuth()
@Controller('customers')
export class CustomersController {
  constructor(private service: CustomersService) {}

  @Get()
  @RequirePermissions(P.CUSTOMER_VIEW)
  findAll(@Query() query: QueryCustomersDto) {
    return this.service.findAll(query);
  }

  @Get('stats')
  @RequirePermissions(P.CUSTOMER_VIEW)
  stats() {
    return this.service.stats();
  }

  @Post()
  @RequirePermissions(P.CUSTOMER_MANAGE)
  create(@Body() dto: CreateCustomerDto, @Actor() actor: RequestActor, @CurrentUser() user: AuthenticatedUser) {
    return this.service.create(dto, actor, user);
  }

  @Get(':id')
  @RequirePermissions(P.CUSTOMER_VIEW)
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id);
  }

  @Patch(':id')
  @RequirePermissions(P.CUSTOMER_MANAGE)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCustomerDto, @Actor() actor: RequestActor, @CurrentUser() user: AuthenticatedUser) {
    return this.service.update(id, dto, actor, user);
  }

  @Patch(':id/deactivate')
  @RequirePermissions(P.CUSTOMER_MANAGE)
  deactivate(@Param('id', ParseUUIDPipe) id: string, @Actor() actor: RequestActor) {
    return this.service.setActive(id, false, actor);
  }

  @Patch(':id/activate')
  @RequirePermissions(P.CUSTOMER_MANAGE)
  activate(@Param('id', ParseUUIDPipe) id: string, @Actor() actor: RequestActor) {
    return this.service.setActive(id, true, actor);
  }

  // Real delete - only works for a customer that was never used
  @Delete(':id')
  @RequirePermissions(P.CUSTOMER_MANAGE)
  remove(@Param('id', ParseUUIDPipe) id: string, @Actor() actor: RequestActor) {
    return this.service.remove(id, actor);
  }

  @Get(':id/ledger')
  @RequirePermissions(P.CUSTOMER_LEDGER_VIEW)
  ledger(@Param('id', ParseUUIDPipe) id: string, @Query() query: QueryCustomerLedgerDto) {
    return this.service.statement(id, query);
  }

  // CSV download needs both: see the ledger AND export data
  @Get(':id/ledger/export')
  @RequirePermissions(P.CUSTOMER_LEDGER_VIEW, P.DATA_EXPORT)
  exportLedger(@Param('id', ParseUUIDPipe) id: string, @Query() query: QueryCustomerLedgerDto) {
    return this.service.exportStatement(id, query);
  }

  @Post(':id/payments')
  @RequirePermissions(P.PAYMENT_RECEIVE)
  receivePayment(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReceivePaymentDto, @Actor() actor: RequestActor) {
    return this.service.receivePayment(id, dto, actor);
  }
}
