import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ImportService } from './import.service';
import { ImportRowsDto } from './import.dto';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { Actor, CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthenticatedUser, RequestActor } from '../common/interfaces/authenticated-user';
import { P } from '../common/constants/permissions';

@ApiTags('Bulk import')
@ApiBearerAuth()
@Controller('import/products')
export class ImportController {
  constructor(private service: ImportService) {}

  @Post('preview')
  @HttpCode(200)
  @RequirePermissions(P.IMPORT_RUN)
  preview(@Body() dto: ImportRowsDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.preview(dto.rows, user);
  }

  @Post('commit')
  @RequirePermissions(P.IMPORT_RUN)
  commit(@Body() dto: ImportRowsDto, @Actor() actor: RequestActor, @CurrentUser() user: AuthenticatedUser) {
    return this.service.commit(dto.rows, dto.fileName ?? 'import.csv', actor, user);
  }

  @Get('history')
  @RequirePermissions(P.IMPORT_RUN)
  history() {
    return this.service.history();
  }
}
