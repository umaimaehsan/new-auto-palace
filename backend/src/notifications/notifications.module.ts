import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NOTIFICATION_ENTITIES } from './notification.entities';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { StockAlertsSubscriber } from './stock-alerts.subscriber';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature(NOTIFICATION_ENTITIES)],
  controllers: [NotificationsController],
  providers: [NotificationsService, StockAlertsSubscriber],
  exports: [NotificationsService],
})
export class NotificationsModule {}
