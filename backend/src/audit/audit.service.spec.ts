import { Test, TestingModule } from '@nestjs/testing';
import { Logger } from '@nestjs/common';
import { AuditService, CreateAuditLogDto } from './audit.service';
import { PrismaService } from '../prisma/prisma.service';

const mockPrisma = {
  auditLog: {
    create: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    groupBy: jest.fn(),
  },
};

const baseDto: CreateAuditLogDto = {
  userId: 1,
  userName: 'Admin',
  userRole: 'ADMIN',
  action: 'UPDATE',
  entity: 'Order',
  entityId: 10,
};

describe('AuditService', () => {
  let service: AuditService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuditService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get(AuditService);
    jest.clearAllMocks();
  });

  describe('log()', () => {
    it('serialises before/after to plain JSON', async () => {
      const date = new Date('2026-01-01T00:00:00.000Z');
      await service.log({
        ...baseDto,
        before: { status: 'PENDING' },
        after: { status: 'PAID', updatedAt: date },
      });

      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entity: 'Order',
          before: { status: 'PENDING' },
          after: { status: 'PAID', updatedAt: '2026-01-01T00:00:00.000Z' },
        }),
      });
    });

    it('leaves before/after undefined when not provided', async () => {
      await service.log(baseDto);
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ before: undefined, after: undefined }),
      });
    });

    it('never throws when the database write fails', async () => {
      const errorSpy = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);
      mockPrisma.auditLog.create.mockRejectedValue(new Error('db down'));

      await expect(service.log(baseDto)).resolves.toBeUndefined();
      expect(errorSpy).toHaveBeenCalled();
      errorSpy.mockRestore();
    });
  });

  describe('findAll()', () => {
    beforeEach(() => {
      mockPrisma.auditLog.findMany.mockResolvedValue([]);
      mockPrisma.auditLog.count.mockResolvedValue(45);
    });

    it('defaults to page 1, limit 20, no filters', async () => {
      const result = await service.findAll({});

      expect(mockPrisma.auditLog.findMany).toHaveBeenCalledWith({
        where: {},
        orderBy: { createdAt: 'desc' },
        skip: 0,
        take: 20,
      });
      expect(result.meta).toEqual({
        total: 45,
        page: 1,
        limit: 20,
        totalPages: 3,
      });
    });

    it('builds the where clause from every filter', async () => {
      await service.findAll({
        entity: 'Order',
        userId: 2,
        action: 'DELETE',
        startDate: '2026-01-01',
        endDate: '2026-01-31',
        page: 3,
        limit: 10,
      });

      expect(mockPrisma.auditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            entity: 'Order',
            userId: 2,
            action: 'DELETE',
            createdAt: {
              gte: new Date('2026-01-01'),
              lte: new Date('2026-01-31'),
            },
          },
          skip: 20,
          take: 10,
        }),
      );
    });

    it('supports an open-ended date range', async () => {
      await service.findAll({ startDate: '2026-01-01' });
      expect(mockPrisma.auditLog.count).toHaveBeenCalledWith({
        where: { createdAt: { gte: new Date('2026-01-01') } },
      });
    });
  });

  it('getStats() returns totals and breakdowns', async () => {
    mockPrisma.auditLog.count.mockResolvedValue(5);
    mockPrisma.auditLog.groupBy
      .mockResolvedValueOnce([{ action: 'CREATE', _count: { action: 5 } }])
      .mockResolvedValueOnce([{ entity: 'Order', _count: { entity: 5 } }]);
    mockPrisma.auditLog.findMany.mockResolvedValue([{ id: 1 }]);

    await expect(service.getStats()).resolves.toEqual({
      total: 5,
      byAction: [{ action: 'CREATE', _count: { action: 5 } }],
      byEntity: [{ entity: 'Order', _count: { entity: 5 } }],
      recentActivity: [{ id: 1 }],
    });
  });
});
