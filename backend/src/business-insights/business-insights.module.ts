import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DiscountApprovalRequest } from './approval-request.entity';
import { BusinessInsightsController } from './business-insights.controller';
import { BusinessInsightsService } from './business-insights.service';
import { AuditModule } from '../audit/audit.module';

@Module({ imports:[TypeOrmModule.forFeature([DiscountApprovalRequest]),AuditModule],controllers:[BusinessInsightsController],providers:[BusinessInsightsService],exports:[BusinessInsightsService,TypeOrmModule] })
export class BusinessInsightsModule {}
