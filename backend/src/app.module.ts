import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { validateEnv } from './config/env.validation';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { RbacModule } from './rbac/rbac.module';
import { HealthController } from './health/health.controller';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { User } from './users/user.entity';
import { Role } from './rbac/role.entity';
import { Permission } from './rbac/permission.entity';
import { AuditLog } from './audit/audit-log.entity';
import { CATALOG_ENTITIES } from './catalog/catalog.entities';
import { PRODUCT_ENTITIES } from './products/product.entities';
import { StockMovement } from './stock/stock-movement.entity';
import { ImportBatch } from './imports/import-batch.entity';
import { CatalogModule } from './catalog/catalog.module';
import { ProductsModule } from './products/products.module';
import { StockModule } from './stock/stock.module';
import { ImportModule } from './imports/import.module';
import { SUPPLIER_ENTITIES } from './suppliers/supplier.entities';
import { PURCHASE_ENTITIES } from './purchases/purchase.entities';
import { DocumentSequence } from './common/entities/document-sequence.entity';
import { SuppliersModule } from './suppliers/suppliers.module';
import { PurchasesModule } from './purchases/purchases.module';
import { CUSTOMER_ENTITIES } from './customers/customer.entities';
import { CustomersModule } from './customers/customers.module';
import { SalesModule } from './sales/sales.module';
import { SALES_ENTITIES } from './sales/sales.entities';
import { SALES_RETURN_ENTITIES } from './sales/sales-return.entity';
import { DashboardModule } from './dashboard/dashboard.module';
import { DashboardTask } from './dashboard/dashboard-task.entity';
import { EmailModule } from './email/email.module';
import { NotificationsModule } from './notifications/notifications.module';
import { NOTIFICATION_ENTITIES } from './notifications/notification.entities';
import { PasswordResetToken } from './auth/password-reset-token.entity';
import { BusinessInsightsModule } from './business-insights/business-insights.module';
import { DiscountApprovalRequest } from './business-insights/approval-request.entity';
/** Register every entity here so TypeORM sees them. Each later module appends its entities. */
export const ENTITIES = [User, Role, Permission, AuditLog, ...CATALOG_ENTITIES, ...PRODUCT_ENTITIES, StockMovement, ImportBatch, DocumentSequence, ...SUPPLIER_ENTITIES, ...PURCHASE_ENTITIES, ...CUSTOMER_ENTITIES,...SALES_ENTITIES,...SALES_RETURN_ENTITIES, DashboardTask, ...NOTIFICATION_ENTITIES, PasswordResetToken, DiscountApprovalRequest];

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (c: ConfigService) => ({
        type: 'postgres' as const,
        host: c.getOrThrow<string>('DB_HOST'),
        port: Number(c.get('DB_PORT')),
        username: c.getOrThrow<string>('DB_USERNAME'),
        password: String(c.getOrThrow<string>('DB_PASSWORD')),
        database: c.getOrThrow<string>('DB_NAME'),
        ssl: c.get('DB_SSL') === 'true' ? { rejectUnauthorized: false } : false,
        entities: ENTITIES,
        synchronize: c.get('DB_SYNC') === 'true',
      }),
    }),
    AuditModule,
    NotificationsModule,
    BusinessInsightsModule,
    AuthModule,
    UsersModule,
    RbacModule,
    CatalogModule,
    ProductsModule,
    StockModule,
    ImportModule,
    SuppliersModule,
    PurchasesModule,
    CustomersModule,
    SalesModule,
    DashboardModule,
    TypeOrmModule.forFeature([User]),
    EmailModule,
  ],
  controllers: [HealthController],
  providers: [
    // Order matters: 1) throttle  2) authenticate  3) role check  4) permission check
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
