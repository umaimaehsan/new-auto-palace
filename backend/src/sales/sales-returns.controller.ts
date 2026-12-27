import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';

import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { SalesReturnsService } from './sales-returns.service';
import { CreateSalesReturnDto } from './sales-return.dto';

import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { Actor } from '../common/decorators/current-user.decorator';
import { RequestActor } from '../common/interfaces/authenticated-user';
import { P } from '../common/constants/permissions';

@ApiTags('Sales Returns')
@ApiBearerAuth()
@Controller('sales-returns')
export class SalesReturnsController {
  constructor(private readonly service: SalesReturnsService) {}

  @Post()
  @RequirePermissions(P.RETURN_PROCESS)
  create(
    @Body() dto: CreateSalesReturnDto,
    @Actor() actor: RequestActor,
  ) {
    return this.service.create(dto, actor);
  }

  @Get()
  @RequirePermissions(P.SALE_VIEW)
  findAll() {
    return this.service.findAll();
  }

  @Get('sale/:saleId/returnable-items')
  @RequirePermissions(P.RETURN_PROCESS)
  getSaleReturnableItems(
    @Param('saleId', ParseUUIDPipe) saleId: string,
  ) {
    return this.service.getSaleReturnableItems(saleId);
  }

  @Get(':id')
  @RequirePermissions(P.SALE_VIEW)
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id);
  }
}