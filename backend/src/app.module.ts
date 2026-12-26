import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { TenantModule } from './tenant/tenant.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { CategoriesModule } from './categories/categories.module';
import { ProductsModule } from './products/products.module';
import { CustomersModule } from './customers/customers.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { OrdersModule } from './orders/orders.module';
import { ExportModule } from './export/export.module';
import { UploadModule } from './upload/upload.module';
import { MailModule } from './mail/mail.module';
import { CacheModule } from './cache/cache.module';
import { GatewayModule } from './gateway/gateway.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AuditModule } from './audit/audit.module';
import { PlatformModule } from './platform/platform.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TenantModule, // AsyncLocalStorage context + TenantContext (Phase C)
    // Giới hạn mặc định; AuthController đặt ngưỡng riêng bằng @Throttle
    ThrottlerModule.forRoot({
      throttlers: [{ name: 'default', ttl: 60_000, limit: 100 }],
      // Chỉ để chạy test/QA tự động; KHÔNG đặt biến này trên production
      skipIf: () => process.env.THROTTLE_DISABLED === 'true',
    }),
    PrismaModule,
    AuthModule,
    UsersModule,
    CategoriesModule,
    ProductsModule,
    CustomersModule,
    DashboardModule,
    CacheModule,
    OrdersModule,
    ExportModule,
    UploadModule,
    MailModule,
    GatewayModule,
    NotificationsModule,
    AuditModule,
    PlatformModule,
  ],
})
export class AppModule {}
