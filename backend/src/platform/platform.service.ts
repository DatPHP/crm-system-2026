import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TenantContext } from '../tenant/tenant-context.service';
import { EventsGateway } from '../gateway/events.gateway';

export interface PlatformActor {
  id: number;
  tenantId: number;
}

/**
 * Nghiệp vụ của người vận hành nền tảng — chạy NGOÀI tenant (bypass có kiểm
 * soát, chỉ ở đây). Không đọc dữ liệu nghiệp vụ của tenant, chỉ số liệu tổng.
 */
@Injectable()
export class PlatformService {
  constructor(
    private prisma: PrismaService,
    private tenantContext: TenantContext,
    private eventsGateway: EventsGateway,
  ) {}

  async listTenants() {
    const tenants = await this.tenantContext.runWithoutTenant(() =>
      this.prisma.tenant.findMany({
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          name: true,
          slug: true,
          plan: true,
          isActive: true,
          createdAt: true,
          _count: {
            select: {
              users: true,
              customers: true,
              products: true,
              orders: true,
            },
          },
        },
      }),
    );
    return tenants.map(({ _count, ...t }) => ({ ...t, counts: _count }));
  }

  /**
   * Đình chỉ / kích hoạt lại công ty. Đình chỉ có hiệu lực ngay:
   * JwtStrategy chặn mọi request (403 TENANT_SUSPENDED), refresh token bị
   * thu hồi và socket realtime bị ngắt.
   */
  async setTenantStatus(id: number, isActive: boolean, actor: PlatformActor) {
    if (!isActive && id === actor.tenantId) {
      throw new ForbiddenException('You cannot suspend your own company');
    }

    return this.tenantContext.runWithoutTenant(async () => {
      const tenant = await this.prisma.tenant.findUnique({ where: { id } });
      if (!tenant) throw new NotFoundException('Company not found');

      const updated = await this.prisma.tenant.update({
        where: { id },
        data: { isActive },
        select: {
          id: true,
          name: true,
          slug: true,
          plan: true,
          isActive: true,
        },
      });

      if (!isActive) {
        await this.prisma.refreshToken.deleteMany({ where: { tenantId: id } });
        this.eventsGateway.disconnectTenant(id);
      }
      return updated;
    });
  }
}
