import { Body, Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { BusinessInsightsService } from './business-insights.service';
import { Actor, CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthenticatedUser, RequestActor } from '../common/interfaces/authenticated-user';
import { CreateDiscountApprovalDto, ReviewDiscountApprovalDto } from './business-insights.dto';

@ApiTags('Business insights') @ApiBearerAuth() @Controller('business-insights')
export class BusinessInsightsController {
  constructor(private readonly service:BusinessInsightsService){}
  @Get('stock-forecast') @RequirePermissions('inventory.view') stock(){return this.service.stockForecast();}
  @Get('analytics') @RequirePermissions('report.view') analytics(@CurrentUser() user:AuthenticatedUser){return this.service.analytics(user);}
  @Get('loyalty/:customerId/history') @RequirePermissions('customer.view') history(@Param('customerId',ParseUUIDPipe) id:string){return this.service.customerPurchaseHistory(id);}
  @Get('loyalty') @RequirePermissions('customer.view') loyalty(@Query('customerId') id?:string){return this.service.loyalty(id);}
  @Get('approvals') approvals(@CurrentUser() user:AuthenticatedUser){
    if (!user.permissions.includes('pos.use') && !user.permissions.includes('approval.manage')) throw new ForbiddenException('You do not have permission to view discount approvals.');
    return this.service.listApprovals(user);
  }
  @Post('approvals') @RequirePermissions('pos.use') create(@Body() body:CreateDiscountApprovalDto,@Actor() actor:RequestActor){return this.service.createApproval(body,actor);}
  @Post('approvals/:id/review') @RequirePermissions('approval.manage') review(@Param('id',ParseUUIDPipe) id:string,@Body() body:ReviewDiscountApprovalDto,@Actor() actor:RequestActor){return this.service.reviewApproval(id,body.approved===true,body.note,actor);}
}
