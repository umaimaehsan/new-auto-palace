import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { SalesService } from './sales.service';
import { CreateSaleDto } from './sales.dto';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import {
  Actor,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import {
  AuthenticatedUser,
  RequestActor,
} from '../common/interfaces/authenticated-user';
import { P } from '../common/constants/permissions';

@ApiTags('Sales')
@ApiBearerAuth()
@Controller('sales')
export class SalesController {
  constructor(private readonly service: SalesService) {}

  @Post()
  @RequirePermissions(P.POS_USE)
  create(
    @Body() dto: CreateSaleDto,
    @Actor() actor: RequestActor,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.create(dto, actor, user);
  }

  @Get()
  @RequirePermissions(P.SALE_VIEW)
  findAll(@Query('q') q?: string) {
    return this.service.findAll(q);
  }

  @Get(':id')
  @RequirePermissions(P.SALE_VIEW)
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id);
  }
}