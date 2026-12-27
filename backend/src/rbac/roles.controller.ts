import { Body, Controller, Get, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RolesService } from './roles.service';
import { UpdateRolePermissionsDto } from './dto/update-role-permissions.dto';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { Actor } from '../common/decorators/current-user.decorator';
import { RequestActor } from '../common/interfaces/authenticated-user';
import { Roles } from '../common/decorators/roles.decorator';
import { P } from '../common/constants/permissions';

@ApiTags('Roles & Permissions')
@ApiBearerAuth()
@Controller()
export class RolesController {
  constructor(private readonly service: RolesService) {}

  @Get('roles')
  @RequirePermissions(P.USER_VIEW)
  findAll() {
    return this.service.findAll();
  }

  @Get('permissions')
  @RequirePermissions(P.USER_VIEW)
  catalogue() {
    return this.service.catalogue();
  }

  /** Editing the permission matrix is Owner-only (role guard) AND needs role.manage (permission guard). */
  @Put('roles/:id/permissions')
  @Roles('owner')
  @RequirePermissions(P.ROLE_MANAGE)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRolePermissionsDto, @Actor() actor: RequestActor) {
    return this.service.updatePermissions(id, dto.permissions, actor);
  }
}
