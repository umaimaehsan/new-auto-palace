import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user';
import { NotificationsService } from './notifications.service';
import { SubscribeDto, UnsubscribeDto } from './notifications.dto';

/** Any signed-in user, but only ever their own rows; content is filtered by their permissions. */
@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}

  @Get('config') config() { return this.service.publicConfig(); }
  @Get() list(@CurrentUser() user: AuthenticatedUser) { return this.service.list(user); }
  @Put('subscriptions') subscribe(@Body() dto: SubscribeDto, @CurrentUser() user: AuthenticatedUser) { return this.service.subscribe(dto, user); }
  @Delete('subscriptions') unsubscribe(@Body() dto: UnsubscribeDto, @CurrentUser() user: AuthenticatedUser) { return this.service.unsubscribe(dto.endpoint, user); }
  @Post('read-all') @HttpCode(200) readAll(@CurrentUser() user: AuthenticatedUser) { return this.service.markRead(user); }
  @Post(':id/read') @HttpCode(200) read(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) { return this.service.markRead(user, id); }
}
