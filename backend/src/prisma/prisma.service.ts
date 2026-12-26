import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { tenantExtension, TenantScopeProvider } from './tenant.extension';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /**
   * Client đã gắn tenant extension — đây là thứ được inject dưới token
   * PrismaService cho toàn app (xem PrismaModule). Kiểu trả về giữ là
   * PrismaService vì extension chỉ thêm hook `query`, không đổi API model.
   */
  static withTenantIsolation(ctx: TenantScopeProvider): PrismaService {
    const base = new PrismaService();
    return base.$extends(tenantExtension(ctx)) as unknown as PrismaService;
  }
}
