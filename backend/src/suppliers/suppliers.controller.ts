import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SuppliersService } from './suppliers.service';
import { CreateSupplierDto, QueryLedgerDto, QuerySuppliersDto, RecordPaymentDto, UpdateSupplierDto } from './suppliers.dto';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { Actor } from '../common/decorators/current-user.decorator';
import { RequestActor } from '../common/interfaces/authenticated-user';
import { P } from '../common/constants/permissions';

@ApiTags('Suppliers')
@ApiBearerAuth()
@Controller('suppliers')
export class SuppliersController {
  constructor(private service: SuppliersService) {}

  @Get()
  @RequirePermissions(P.SUPPLIER_VIEW)
  findAll(@Query() query: QuerySuppliersDto) {
    return this.service.findAll(query);
  }

  @Get('stats')
  @RequirePermissions(P.SUPPLIER_VIEW)
  stats() {
    return this.service.stats();
  }

  @Post()
  @RequirePermissions(P.SUPPLIER_MANAGE)
  create(@Body() dto: CreateSupplierDto, @Actor() actor: RequestActor) {
    return this.service.create(dto, actor);
  }

  @Get(':id')
  @RequirePermissions(P.SUPPLIER_VIEW)
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id);
  }

  @Patch(':id')
  @RequirePermissions(P.SUPPLIER_MANAGE)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSupplierDto, @Actor() actor: RequestActor) {
    return this.service.update(id, dto, actor);
  }

  @Patch(':id/deactivate')
  @RequirePermissions(P.SUPPLIER_MANAGE)
  deactivate(@Param('id', ParseUUIDPipe) id: string, @Actor() actor: RequestActor) {
    return this.service.setActive(id, false, actor);
  }

  @Patch(':id/activate')
  @RequirePermissions(P.SUPPLIER_MANAGE)
  activate(@Param('id', ParseUUIDPipe) id: string, @Actor() actor: RequestActor) {
    return this.service.setActive(id, true, actor);
  }

  // Real delete - only works for a supplier that was never used
  @Delete(':id')
  @RequirePermissions(P.SUPPLIER_MANAGE)
  remove(@Param('id', ParseUUIDPipe) id: string, @Actor() actor: RequestActor) {
    return this.service.remove(id, actor);
  }

  @Get(':id/ledger')
  @RequirePermissions(P.SUPPLIER_LEDGER_VIEW)
  ledger(@Param('id', ParseUUIDPipe) id: string, @Query() query: QueryLedgerDto) {
    return this.service.statement(id, query);
  }

  @Get(':id/ledger/statement')
  @RequirePermissions(P.SUPPLIER_LEDGER_VIEW)
  fullStatement(@Param('id', ParseUUIDPipe) id: string, @Query() query: QueryLedgerDto) {
    return this.service.fullStatement(id, query);
  }

  // CSV download needs both: see the ledger AND export data
  @Get(':id/ledger/export')
  @RequirePermissions(P.SUPPLIER_LEDGER_VIEW, P.DATA_EXPORT)
  exportLedger(@Param('id', ParseUUIDPipe) id: string, @Query() query: QueryLedgerDto) {
    return this.service.exportStatement(id, query);
  }

  @Post(':id/payments')
  @RequirePermissions(P.SUPPLIER_MANAGE)
  pay(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RecordPaymentDto, @Actor() actor: RequestActor) {
    return this.service.recordPayment(id, dto, actor);
  }
}
