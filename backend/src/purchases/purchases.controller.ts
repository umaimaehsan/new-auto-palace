import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PurchasesService } from './purchases.service';
import { CancelPurchaseDto, CreatePurchaseDto, QueryPurchasesDto, UpdatePurchaseDto } from './purchases.dto';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { Actor } from '../common/decorators/current-user.decorator';
import { RequestActor } from '../common/interfaces/authenticated-user';
import { P } from '../common/constants/permissions';

@ApiTags('Purchases')
@ApiBearerAuth()
@Controller('purchases')
export class PurchasesController {
  constructor(private service: PurchasesService) {}

  @Get()
  @RequirePermissions(P.PURCHASE_VIEW)
  findAll(@Query() query: QueryPurchasesDto) {
    return this.service.findAll(query);
  }

  @Get('stats')
  @RequirePermissions(P.PURCHASE_VIEW)
  stats() {
    return this.service.stats();
  }

  // Creates a DRAFT. Nothing happens to stock or the supplier balance until it is posted.
  @Post()
  @RequirePermissions(P.PURCHASE_CREATE)
  create(@Body() dto: CreatePurchaseDto, @Actor() actor: RequestActor) {
    return this.service.create(dto, actor);
  }

  @Get(':id')
  @RequirePermissions(P.PURCHASE_VIEW)
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id);
  }

  @Patch(':id')
  @RequirePermissions(P.PURCHASE_CREATE)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePurchaseDto, @Actor() actor: RequestActor) {
    return this.service.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions(P.PURCHASE_CREATE)
  remove(@Param('id', ParseUUIDPipe) id: string, @Actor() actor: RequestActor) {
    return this.service.remove(id, actor);
  }

  @Post(':id/post')
  @HttpCode(200)
  @RequirePermissions(P.PURCHASE_CREATE)
  post(@Param('id', ParseUUIDPipe) id: string, @Actor() actor: RequestActor) {
    return this.service.post(id, actor);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @RequirePermissions(P.PURCHASE_CANCEL)
  cancel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelPurchaseDto, @Actor() actor: RequestActor) {
    return this.service.cancel(id, dto, actor);
  }
}
