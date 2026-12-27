import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsUUID, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { CatalogService } from './catalog.service';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { Actor } from '../common/decorators/current-user.decorator';
import { RequestActor } from '../common/interfaces/authenticated-user';
import { P } from '../common/constants/permissions';

class NameDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString() @IsNotEmpty({ message: 'Name is required.' }) @MaxLength(80)
  name: string;
}

class ModelDto extends NameDto {
  @IsUUID('4', { message: 'Select a vehicle brand.' })
  vehicleBrandId: string;
}

@ApiTags('Catalog lookups')
@ApiBearerAuth()
@Controller('catalog')
export class CatalogController {
  constructor(private service: CatalogService) {}

  @Get()
  @RequirePermissions(P.PRODUCT_VIEW)
  getAll() {
    return this.service.getAll();
  }

  @Post('categories')
  @RequirePermissions(P.PRODUCT_CREATE)
  createCategory(@Body() dto: NameDto, @Actor() actor: RequestActor) {
    return this.service.createCategory(dto.name, actor);
  }

  @Post('manufacturers')
  @RequirePermissions(P.PRODUCT_CREATE)
  createManufacturer(@Body() dto: NameDto, @Actor() actor: RequestActor) {
    return this.service.createManufacturer(dto.name, actor);
  }

  @Post('vehicle-brands')
  @RequirePermissions(P.PRODUCT_CREATE)
  createBrand(@Body() dto: NameDto, @Actor() actor: RequestActor) {
    return this.service.createBrand(dto.name, actor);
  }

  @Post('vehicle-models')
  @RequirePermissions(P.PRODUCT_CREATE)
  createModel(@Body() dto: ModelDto, @Actor() actor: RequestActor) {
    return this.service.createModel(dto.vehicleBrandId, dto.name, actor);
  }
}
