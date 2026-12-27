import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { StockService } from './stock.service';
import { AdjustStockDto, QueryMovementsDto } from './stock.dto';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { Actor } from '../common/decorators/current-user.decorator';
import { RequestActor } from '../common/interfaces/authenticated-user';
import { P } from '../common/constants/permissions';

@ApiTags('Stock')
@ApiBearerAuth()
@Controller('stock')
export class StockController {
  constructor(private service: StockService) {}

  @Get('movements')
  @RequirePermissions(P.INVENTORY_VIEW)
  movements(@Query() query: QueryMovementsDto) {
    return this.service.findMovements(query);
  }

  @Get('summary')
  @RequirePermissions(P.INVENTORY_VIEW)
  summary() {
    return this.service.summary();
  }

  @Post('adjustments')
  @RequirePermissions(P.STOCK_ADJUST)
  adjust(@Body() dto: AdjustStockDto, @Actor() actor: RequestActor) {
    return this.service.adjust(dto, actor);
  }
}
