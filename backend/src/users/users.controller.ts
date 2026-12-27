import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UsersService, toUserResponse } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { QueryUsersDto, ResetPasswordDto, SetStatusDto } from './dto/user-misc.dto';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { Actor, CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthenticatedUser, RequestActor } from '../common/interfaces/authenticated-user';
import { P } from '../common/constants/permissions';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly service: UsersService) {}

  @Get()
  @RequirePermissions(P.USER_VIEW)
  findAll(@Query() query: QueryUsersDto) {
    return this.service.findAll(query);
  }

  @Get('stats')
  @RequirePermissions(P.USER_VIEW)
  stats() {
    return this.service.stats();
  }

  @Get('username-available/:username')
  @RequirePermissions(P.USER_MANAGE)
  usernameAvailable(@Param('username') username: string) {
    return this.service.usernameAvailable(username);
  }

  @Get(':id')
  @RequirePermissions(P.USER_VIEW)
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return toUserResponse(await this.service.findOne(id));
  }

  @Post()
  @RequirePermissions(P.USER_MANAGE)
  create(@Body() dto: CreateUserDto, @Actor() actor: RequestActor, @CurrentUser() me: AuthenticatedUser) {
    return this.service.create(dto, actor, me);
  }

  @Patch(':id')
  @RequirePermissions(P.USER_MANAGE)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUserDto, @Actor() actor: RequestActor, @CurrentUser() me: AuthenticatedUser) {
    return this.service.update(id, dto, actor, me);
  }

  @Patch(':id/status')
  @RequirePermissions(P.USER_MANAGE)
  setStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SetStatusDto, @Actor() actor: RequestActor, @CurrentUser() me: AuthenticatedUser) {
    return this.service.setStatus(id, dto.status, actor, me);
  }

  @Post(':id/reset-password')
  @RequirePermissions(P.USER_MANAGE)
  resetPassword(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ResetPasswordDto, @Actor() actor: RequestActor, @CurrentUser() me: AuthenticatedUser) {
    return this.service.resetPassword(id, dto.password, dto.mustChangePassword ?? true, actor, me);
  }

  @Delete(':id')
  @RequirePermissions(P.USER_MANAGE)
  remove(@Param('id', ParseUUIDPipe) id: string, @Actor() actor: RequestActor, @CurrentUser() me: AuthenticatedUser) {
    return this.service.remove(id, actor, me);
  }
}
