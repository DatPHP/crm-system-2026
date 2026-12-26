import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { TenantContext } from '../tenant/tenant-context.service';

@Global() // Global: không cần import lại ở các module khác
@Module({
  providers: [
    {
      // Mọi service inject PrismaService đều nhận client đã lọc theo tenant
      provide: PrismaService,
      inject: [TenantContext],
      useFactory: (ctx: TenantContext) =>
        PrismaService.withTenantIsolation(ctx),
    },
  ],
  exports: [PrismaService],
})
export class PrismaModule {}
