import { Test, TestingModule } from '@nestjs/testing';
import { DashboardService } from './dashboard.service';
import { PrismaService } from '../prisma/prisma.service';
import { CacheService } from '../cache/cache.service';

const mockPrisma = {
  product: { count: jest.fn() },
  customer: { count: jest.fn() },
  order: {
    count: jest.fn(),
    aggregate: jest.fn(),
    findMany: jest.fn(),
    groupBy: jest.fn(),
  },
};

const mockCache = { getOrSet: jest.fn() };

describe('DashboardService', () => {
  let service: DashboardService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DashboardService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: CacheService, useValue: mockCache },
      ],
    }).compile();

    service = module.get(DashboardService);
    jest.clearAllMocks();
    mockCache.getOrSet.mockImplementation(
      (_k: string, _t: number, fetcher: () => Promise<unknown>) => fetcher(),
    );

    mockPrisma.product.count.mockResolvedValue(12);
    mockPrisma.order.count.mockResolvedValue(30);
    mockPrisma.customer.count.mockResolvedValue(8);
    mockPrisma.order.findMany.mockResolvedValue([{ id: 1 }]);
    mockPrisma.order.groupBy.mockResolvedValue([
      { status: 'PENDING', _count: { status: 3 } },
    ]);
  });

  it('aggregates counts, revenue, recent orders and status breakdown', async () => {
    mockPrisma.order.aggregate.mockResolvedValue({
      _sum: { totalPrice: 1500 },
    });

    const result = await service.getSummary();

    expect(result).toEqual({
      totalProducts: 12,
      totalOrders: 30,
      totalCustomers: 8,
      revenue: 1500,
      recentOrders: [{ id: 1 }],
      ordersByStatus: [{ status: 'PENDING', _count: { status: 3 } }],
    });
    expect(mockCache.getOrSet).toHaveBeenCalledWith(
      'dashboard:summary',
      CacheService.TTL.DASHBOARD,
      expect.any(Function),
    );
  });

  it('counts only active products and COMPLETED revenue', async () => {
    mockPrisma.order.aggregate.mockResolvedValue({ _sum: { totalPrice: 0 } });

    await service.getSummary();

    expect(mockPrisma.product.count).toHaveBeenCalledWith({
      where: { isActive: true },
    });
    expect(mockPrisma.order.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: 'COMPLETED' } }),
    );
    expect(mockPrisma.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 5, orderBy: { createdAt: 'desc' } }),
    );
  });

  it('returns revenue 0 when there are no completed orders', async () => {
    mockPrisma.order.aggregate.mockResolvedValue({
      _sum: { totalPrice: null },
    });

    const result = await service.getSummary();

    expect(result.revenue).toBe(0);
  });
});
