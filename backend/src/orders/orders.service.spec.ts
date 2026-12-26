import { Test, TestingModule } from '@nestjs/testing';
import { OrdersService } from './orders.service';
import { PrismaService } from '../prisma/prisma.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { MailService } from '../mail/mail.service';
import { CacheService } from '../cache/cache.service';
import { EventsGateway } from '../gateway/events.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { TenantContext } from '../tenant/tenant-context.service';
import { createTenantContextMock } from '../tenant/tenant-context.mock';

// ─── MOCK DATA ────────────────────────────────────────
const mockCustomer = {
  id: 1,
  fullName: 'Nguyen Van A',
  email: 'a@gmail.com',
};

const mockProduct = {
  id: 1,
  title: 'iPhone 15',
  sku: 'IP15',
  price: 999,
  stockQuantity: 10,
  isActive: true,
};

const mockOrder = {
  id: 1,
  orderCode: 'ORD-20260521-001',
  customerId: 1,
  totalPrice: 1998,
  status: 'PENDING',
  createdById: 1,
  createdAt: new Date(),
  updatedAt: new Date(),
  customer: mockCustomer,
  orderItems: [
    { id: 1, productId: 1, quantity: 2, unitPrice: 999, subtotal: 1998 },
  ],
  orderHistories: [],
};

// ─── MOCK SERVICES ────────────────────────────────────
const mockPrismaService = {
  order: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
  },
  customer: { findUnique: jest.fn() },
  product: { findUnique: jest.fn(), update: jest.fn(), count: jest.fn() },
  orderHistory: { create: jest.fn() },
  tenant: { findUnique: jest.fn().mockResolvedValue({ name: 'Acme' }) },
  $transaction: jest.fn(),
};

const mockMailService = {
  sendOrderConfirmation: jest.fn().mockResolvedValue({}),
  sendOrderStatusUpdate: jest.fn().mockResolvedValue({}),
};

const mockCacheService = {
  get: jest.fn().mockResolvedValue(null),
  set: jest.fn().mockResolvedValue(undefined),
  del: jest.fn().mockResolvedValue(undefined),
  delPattern: jest.fn().mockResolvedValue(undefined),
  getOrSet: jest.fn().mockImplementation((_key, _ttl, fetcher) => fetcher()),
};

const mockGateway = {
  emitOrderCreated: jest.fn(),
  emitOrderUpdated: jest.fn(),
  emitDashboardUpdated: jest.fn(),
  emitNotification: jest.fn(),
};

// ← THÊM mock NotificationsService
const mockNotificationsService = {
  create: jest.fn().mockResolvedValue({}),
  createForAllAdmins: jest.fn().mockResolvedValue([]),
  findAll: jest.fn().mockResolvedValue({ notifications: [], unreadCount: 0 }),
  markAsRead: jest.fn().mockResolvedValue({}),
  markAllAsRead: jest.fn().mockResolvedValue({}),
  remove: jest.fn().mockResolvedValue({}),
  clearRead: jest.fn().mockResolvedValue({}),
};

// ─── TEST SUITE ───────────────────────────────────────
describe('OrdersService', () => {
  let service: OrdersService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: MailService, useValue: mockMailService },
        { provide: CacheService, useValue: mockCacheService },
        { provide: EventsGateway, useValue: mockGateway },
        { provide: NotificationsService, useValue: mockNotificationsService }, // ← thêm
        { provide: TenantContext, useValue: createTenantContextMock(1) },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
    jest.clearAllMocks();

    // Reset getOrSet về default sau mỗi test
    mockCacheService.getOrSet.mockImplementation(
      (_key: string, _ttl: number, fetcher: () => any) => fetcher(),
    );
  });

  // ─── findAll ──────────────────────────────────────────
  describe('findAll()', () => {
    it('should return paginated orders', async () => {
      mockPrismaService.order.findMany.mockResolvedValue([mockOrder]);
      mockPrismaService.order.count.mockResolvedValue(1);

      const result = await service.findAll(undefined, { page: 1, limit: 10 });

      expect(result.data).toHaveLength(1);
      expect(result.meta.total).toBe(1);
      expect(result.meta.page).toBe(1);
      expect(result.meta.totalPages).toBe(1);
    });

    it('should filter by search term', async () => {
      mockPrismaService.order.findMany.mockResolvedValue([]);
      mockPrismaService.order.count.mockResolvedValue(0);

      const result = await service.findAll('ORD-999', { page: 1, limit: 10 });

      expect(result.data).toHaveLength(0);
      expect(result.meta.total).toBe(0);
      expect(mockPrismaService.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ OR: expect.any(Array) }),
        }),
      );
    });
  });

  // ─── findOne ──────────────────────────────────────────
  describe('findOne()', () => {
    it('should return order by id', async () => {
      mockPrismaService.order.findUnique.mockResolvedValue(mockOrder);

      const result = await service.findOne(1);

      expect(result.orderCode).toBe('ORD-20260521-001');
    });

    it('should throw NotFoundException if order not found', async () => {
      mockPrismaService.order.findUnique.mockResolvedValue(null);

      await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
    });
  });

  // ─── create ───────────────────────────────────────────
  describe('create()', () => {
    const createDto = {
      customerId: 1,
      items: [{ productId: 1, quantity: 2 }],
    };

    it('should create order successfully with transaction', async () => {
      mockPrismaService.$transaction.mockImplementation(
        async (callback: any) => {
          const tx = {
            customer: { findUnique: jest.fn().mockResolvedValue(mockCustomer) },
            product: {
              findUnique: jest.fn().mockResolvedValue(mockProduct),
              updateMany: jest.fn().mockResolvedValue({ count: 1 }),
            },
            order: {
              create: jest.fn().mockResolvedValue(mockOrder),
            },
            tenantSequence: {
              upsert: jest.fn().mockResolvedValue({ value: 1 }),
            },
            orderHistory: { create: jest.fn().mockResolvedValue({}) },
          };
          return callback(tx);
        },
      );

      // Mock findUnique sau transaction (để gửi email)
      mockPrismaService.order.findUnique.mockResolvedValue({
        ...mockOrder,
        customer: mockCustomer,
        orderItems: mockOrder.orderItems.map((i) => ({
          ...i,
          product: mockProduct,
        })),
      });

      const result = await service.create(createDto, 1);

      expect(result.orderCode).toBe('ORD-20260521-001');
      expect(mockPrismaService.$transaction).toHaveBeenCalledTimes(1);
      expect(mockCacheService.del).toHaveBeenCalledWith('dashboard:summary');
      expect(mockCacheService.delPattern).toHaveBeenCalledWith('orders:*');

      // Verify notification được tạo
      expect(mockNotificationsService.createForAllAdmins).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'order_created',
        }),
      );
    });

    it('takes the order number from the tenant sequence (no count())', async () => {
      const upsert = jest.fn().mockResolvedValue({ value: 26 });
      const orderCreate = jest.fn().mockResolvedValue(mockOrder);
      mockPrismaService.$transaction.mockImplementation(
        (callback: (tx: unknown) => Promise<unknown>) =>
          callback({
            customer: { findUnique: jest.fn().mockResolvedValue(mockCustomer) },
            product: {
              findUnique: jest.fn().mockResolvedValue(mockProduct),
              updateMany: jest.fn().mockResolvedValue({ count: 1 }),
            },
            order: { create: orderCreate },
            tenantSequence: { upsert },
            orderHistory: { create: jest.fn().mockResolvedValue({}) },
          }),
      );
      mockPrismaService.order.findUnique.mockResolvedValue(null);

      await service.create(createDto, 1);

      expect(upsert).toHaveBeenCalledWith({
        where: { tenantId_name: { tenantId: 1, name: 'order' } },
        create: { tenantId: 1, name: 'order', value: 1 },
        update: { value: { increment: 1 } },
        select: { value: true },
      });
      const [[arg]] = orderCreate.mock.calls as [
        [{ data: { orderCode: string } }],
      ];
      expect(arg.data.orderCode).toMatch(/^ORD-[0-9]{8}-026$/);
      expect(mockPrismaService.order.count).not.toHaveBeenCalled();
    });

    it('rejects the order when stock was taken by a concurrent order', async () => {
      mockPrismaService.$transaction.mockImplementation(
        (callback: (tx: unknown) => Promise<unknown>) =>
          callback({
            customer: { findUnique: jest.fn().mockResolvedValue(mockCustomer) },
            product: {
              findUnique: jest.fn().mockResolvedValue(mockProduct),
              updateMany: jest.fn().mockResolvedValue({ count: 0 }),
            },
            order: { create: jest.fn().mockResolvedValue(mockOrder) },
            tenantSequence: {
              upsert: jest.fn().mockResolvedValue({ value: 2 }),
            },
            orderHistory: { create: jest.fn() },
          }),
      );

      await expect(service.create(createDto, 1)).rejects.toThrow(
        'no longer has enough stock',
      );
      expect(mockGateway.emitOrderCreated).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException if customer not found', async () => {
      mockPrismaService.$transaction.mockImplementation(
        async (callback: any) => {
          const tx = {
            customer: { findUnique: jest.fn().mockResolvedValue(null) },
          };
          return callback(tx);
        },
      );

      await expect(service.create(createDto, 1)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw BadRequestException if stock insufficient', async () => {
      const lowStockProduct = { ...mockProduct, stockQuantity: 1 };

      mockPrismaService.$transaction.mockImplementation(
        async (callback: any) => {
          const tx = {
            customer: { findUnique: jest.fn().mockResolvedValue(mockCustomer) },
            product: {
              findUnique: jest.fn().mockResolvedValue(lowStockProduct),
            },
          };
          return callback(tx);
        },
      );

      await expect(service.create(createDto, 1)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException if product inactive', async () => {
      const inactiveProduct = { ...mockProduct, isActive: false };

      mockPrismaService.$transaction.mockImplementation(
        async (callback: any) => {
          const tx = {
            customer: { findUnique: jest.fn().mockResolvedValue(mockCustomer) },
            product: {
              findUnique: jest.fn().mockResolvedValue(inactiveProduct),
            },
          };
          return callback(tx);
        },
      );

      await expect(service.create(createDto, 1)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  // ─── cancel ───────────────────────────────────────────
  describe('cancel()', () => {
    it('should cancel order and restore stock', async () => {
      const pendingOrder = { ...mockOrder, status: 'PENDING' };

      mockPrismaService.$transaction.mockImplementation(
        async (callback: any) => {
          const tx = {
            order: {
              findUnique: jest.fn().mockResolvedValue(pendingOrder),
              update: jest
                .fn()
                .mockResolvedValue({ ...pendingOrder, status: 'CANCELLED' }),
            },
            product: { update: jest.fn().mockResolvedValue(mockProduct) },
            orderHistory: { create: jest.fn().mockResolvedValue({}) },
          };
          return callback(tx);
        },
      );

      // Mock findUnique sau transaction (để gửi notification)
      mockPrismaService.order.findUnique.mockResolvedValue({
        ...mockOrder,
        status: 'CANCELLED',
        customer: mockCustomer,
      });

      const result = await service.cancel(1, 1);

      expect(result.status).toBe('CANCELLED');
      expect(mockCacheService.del).toHaveBeenCalledWith('dashboard:summary');
      expect(mockCacheService.delPattern).toHaveBeenCalledWith('orders:*');
    });

    it('should throw BadRequestException if already cancelled', async () => {
      const cancelledOrder = { ...mockOrder, status: 'CANCELLED' };

      mockPrismaService.$transaction.mockImplementation(
        async (callback: any) => {
          const tx = {
            order: { findUnique: jest.fn().mockResolvedValue(cancelledOrder) },
          };
          return callback(tx);
        },
      );

      await expect(service.cancel(1, 1)).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if order completed', async () => {
      const completedOrder = { ...mockOrder, status: 'COMPLETED' };

      mockPrismaService.$transaction.mockImplementation(
        async (callback: any) => {
          const tx = {
            order: { findUnique: jest.fn().mockResolvedValue(completedOrder) },
          };
          return callback(tx);
        },
      );

      await expect(service.cancel(1, 1)).rejects.toThrow(BadRequestException);
    });
  });

  // ─── update ───────────────────────────────────────────
  describe('update()', () => {
    it('should update order successfully', async () => {
      mockPrismaService.order.findUnique
        .mockResolvedValueOnce(mockOrder) // lần 1: findOne()
        .mockResolvedValueOnce({ ...mockOrder, customer: mockCustomer }); // lần 2: gửi email/notification

      mockPrismaService.order.update.mockResolvedValue({
        ...mockOrder,
        status: 'COMPLETED',
      });

      mockPrismaService.orderHistory = {
        create: jest.fn().mockResolvedValue({}),
      };

      const result = await service.update(1, { status: 'COMPLETED' as any }, 1);

      expect(result.status).toBe('COMPLETED');
      expect(mockCacheService.del).toHaveBeenCalledWith('dashboard:summary');
      expect(mockCacheService.delPattern).toHaveBeenCalledWith('orders:*');

      // Verify notification được tạo khi đổi status
      expect(mockNotificationsService.createForAllAdmins).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'order_completed',
        }),
      );
    });

    it('should restore stock when status is set to CANCELLED', async () => {
      const pendingOrder = {
        ...mockOrder,
        status: 'PENDING',
        orderItems: [{ productId: 1, quantity: 3 }],
      };
      mockPrismaService.order.findUnique.mockResolvedValue({
        ...pendingOrder,
        customer: mockCustomer,
      });

      const productUpdate = jest.fn().mockResolvedValue(mockProduct);
      const txOrderUpdate = jest
        .fn()
        .mockResolvedValue({ ...pendingOrder, status: 'CANCELLED' });
      mockPrismaService.$transaction.mockImplementation(
        (callback: (tx: unknown) => Promise<unknown>) =>
          callback({
            order: {
              findUnique: jest.fn().mockResolvedValue(pendingOrder),
              update: txOrderUpdate,
            },
            product: { update: productUpdate },
            orderHistory: { create: jest.fn().mockResolvedValue({}) },
          }),
      );

      await service.update(1, { status: 'CANCELLED' }, 1);

      expect(productUpdate).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { stockQuantity: { increment: 3 } },
      });
      expect(txOrderUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ data: { status: 'CANCELLED' } }),
      );
      expect(mockPrismaService.order.update).not.toHaveBeenCalled();
      expect(mockNotificationsService.createForAllAdmins).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'order_cancelled' }),
      );
      expect(mockCacheService.delPattern).toHaveBeenCalledWith('products:*');
    });

    it('should throw NotFoundException if order not found', async () => {
      mockPrismaService.order.findUnique.mockResolvedValue(null);

      await expect(service.update(999, {}, 1)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('rejects moving an order to a customer of another company', async () => {
      mockPrismaService.order.findUnique.mockResolvedValue(mockOrder);
      // findUnique đã được extension lọc theo tenant → khách công ty khác = null
      mockPrismaService.customer.findUnique.mockResolvedValue(null);

      await expect(service.update(1, { customerId: 999 }, 1)).rejects.toThrow(
        NotFoundException,
      );
      expect(mockPrismaService.order.update).not.toHaveBeenCalled();
    });

    it('keeps the not-found contract', async () => {
      mockPrismaService.order.findUnique.mockResolvedValue(null);
      await expect(service.update(999, {}, 1)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
