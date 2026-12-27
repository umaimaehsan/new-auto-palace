import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user';
import { P } from '../common/constants/permissions';
import { DashboardService } from './dashboard.service';
import { CreateDashboardTaskDto, UpdateDashboardTaskDto } from './dashboard.dto';

@ApiTags('Dashboard')
@ApiBearerAuth()
@Controller('dashboard')
@RequirePermissions(P.DASHBOARD_VIEW)
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  @Get('summary')
  summary(@CurrentUser() user: AuthenticatedUser) {
    return this.service.summary(user);
  }

  @Get('daily-sales')
  dailySales(@CurrentUser() user: AuthenticatedUser) {
    return this.service.dailySales(user);
  }

  @Get('tasks')
  tasks(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listTasks(user);
  }

  @Post('tasks')
  createTask(@Body() dto: CreateDashboardTaskDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createTask(dto, user);
  }

  @Patch('tasks/:id')
  updateTask(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDashboardTaskDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.updateTask(id, dto, user);
  }

  @Patch('tasks/:id/complete')
  completeTask(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.completeTask(id, user);
  }
}
