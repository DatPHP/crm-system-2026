import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PlatformService } from './platform.service';
import { PrismaService } from '../prisma/prisma.service';
import { EventsGateway } from '../gateway/events.gateway';
import { createTenantContextMock } from '../tenant/tenant-context.mock';

describe('PlatformService', () => {
  const prisma = {
    tenant: { findMany: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
    refreshToken: { deleteMany: jest.fn() },
  };
  const gateway = { disconnectTenant: jest.fn() };
  let ctx: ReturnType<typeof createTenantContextMock>;
  let service: PlatformService;
  const actor = { id: 1, tenantId: 1 };

  beforeEach(() => {
    jest.clearAllMocks();
    ctx = createTenantContextMock(1);
    service = new PlatformService(
      prisma as unknown as PrismaService,
      ctx,
      gateway as unknown as EventsGateway,
    );
  });

  it('listTenants() reads across tenants in bypass mode and flattens counts', async () => {
    prisma.tenant.findMany.mockImplementation(() => {
      // phải chạy trong bypass
      expect(ctx.isBypassed()).toBe(true);
      return Promise.resolve([
        {
          id: 2,
          name: 'Acme',
          _count: { users: 3, customers: 4, products: 5, orders: 6 },
        },
      ]);
    });

    await expect(service.listTenants()).resolves.toEqual([
      {
        id: 2,
        name: 'Acme',
        counts: { users: 3, customers: 4, products: 5, orders: 6 },
      },
    ]);
    expect(ctx.runWithoutTenant).toHaveBeenCalled();
  });

  it('suspending a company revokes its sessions and sockets', async () => {
    prisma.tenant.findUnique.mockResolvedValue({ id: 2 });
    prisma.tenant.update.mockResolvedValue({ id: 2, isActive: false });

    await service.setTenantStatus(2, false, actor);

    expect(prisma.tenant.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 2 }, data: { isActive: false } }),
    );
    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { tenantId: 2 },
    });
    expect(gateway.disconnectTenant).toHaveBeenCalledWith(2);
  });

  it('reactivating does not revoke anything', async () => {
    prisma.tenant.findUnique.mockResolvedValue({ id: 2 });
    prisma.tenant.update.mockResolvedValue({ id: 2, isActive: true });

    await service.setTenantStatus(2, true, actor);
    expect(prisma.refreshToken.deleteMany).not.toHaveBeenCalled();
    expect(gateway.disconnectTenant).not.toHaveBeenCalled();
  });

  it('cannot suspend your own company', async () => {
    await expect(service.setTenantStatus(1, false, actor)).rejects.toThrow(
      ForbiddenException,
    );
    expect(prisma.tenant.update).not.toHaveBeenCalled();
  });

  it('404 for an unknown company', async () => {
    prisma.tenant.findUnique.mockResolvedValue(null);
    await expect(service.setTenantStatus(9, false, actor)).rejects.toThrow(
      NotFoundException,
    );
  });
});
