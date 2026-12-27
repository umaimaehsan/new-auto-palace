import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ProductsService } from './products.service';
import { CreateProductDto, QueryProductsDto, UpdateProductDto } from './products.dto';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { Actor, CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthenticatedUser, RequestActor } from '../common/interfaces/authenticated-user';
import { P } from '../common/constants/permissions';

@ApiTags('Products')
@ApiBearerAuth()
@Controller('products')
export class ProductsController {
  constructor(private service: ProductsService) {}

  @Get()
  @RequirePermissions(P.PRODUCT_VIEW)
  findAll(@Query() query: QueryProductsDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.findAll(query, user);
  }

  @Get('stats')
  @RequirePermissions(P.INVENTORY_VIEW)
  stats(@CurrentUser() user: AuthenticatedUser) {
    return this.service.stats(user);
  }

  @Get('export')
  @RequirePermissions(P.DATA_EXPORT)
  exportAll(@CurrentUser() user: AuthenticatedUser) {
    return this.service.exportAll(user);
  }

  @Get(':id')
  @RequirePermissions(P.PRODUCT_VIEW)
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.findOne(id, user);
  }

  @Post()
  @RequirePermissions(P.PRODUCT_CREATE)
  create(@Body() dto: CreateProductDto, @Actor() actor: RequestActor, @CurrentUser() user: AuthenticatedUser) {
    return this.service.create(dto, actor, user);
  }

  @Patch(':id')
  @RequirePermissions(P.PRODUCT_EDIT)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProductDto, @Actor() actor: RequestActor, @CurrentUser() user: AuthenticatedUser) {
    return this.service.update(id, dto, actor, user);
  }

  // Delete = deactivate (keeps history)
  @Delete(':id')
  @RequirePermissions(P.PRODUCT_DEACTIVATE)
  deactivate(@Param('id', ParseUUIDPipe) id: string, @Actor() actor: RequestActor) {
    return this.service.setActive(id, false, actor);
  }

  @Patch(':id/activate')
  @RequirePermissions(P.PRODUCT_DEACTIVATE)
  activate(@Param('id', ParseUUIDPipe) id: string, @Actor() actor: RequestActor) {
    return this.service.setActive(id, true, actor);
  }
}
