import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { CustomersService } from './customers.service';
import { PrismaService } from '../prisma/prisma.service';

const mockPrisma = {
  customer: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
};

const customer = { id: 1, fullName: 'John Doe', email: 'john@example.com' };

describe('CustomersService', () => {
  let service: CustomersService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CustomersService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get(CustomersService);
    jest.clearAllMocks();
  });

  describe('findAll()', () => {
    it('defaults to page 1, limit 10 with no filter', async () => {
      mockPrisma.customer.findMany.mockResolvedValue([customer]);
      mockPrisma.customer.count.mockResolvedValue(1);

      const result = await service.findAll();

      expect(mockPrisma.customer.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: {}, skip: 0, take: 10 }),
      );
      expect(result.meta).toEqual({
        total: 1,
        page: 1,
        limit: 10,
        totalPages: 1,
        hasNext: false,
        hasPrev: false,
      });
    });

    it('searches name, email and phone case-insensitively and paginates', async () => {
      mockPrisma.customer.findMany.mockResolvedValue([]);
      mockPrisma.customer.count.mockResolvedValue(25);

      const result = await service.findAll('john', { page: 2, limit: 10 });

      const args = mockPrisma.customer.findMany.mock.calls[0][0] as {
        where: { OR: unknown[] };
        skip: number;
      };
      expect(args.where.OR).toHaveLength(3);
      expect(args.where.OR).toContainEqual({
        phone: { contains: 'john', mode: 'insensitive' },
      });
      expect(args.skip).toBe(10);
      expect(result.meta.hasNext).toBe(true);
      expect(result.meta.hasPrev).toBe(true);
    });
  });

  describe('findOne()', () => {
    it('returns the customer with orders', async () => {
      mockPrisma.customer.findUnique.mockResolvedValue(customer);
      await expect(service.findOne(1)).resolves.toEqual(customer);
      expect(mockPrisma.customer.findUnique).toHaveBeenCalledWith({
        where: { id: 1 },
        include: { orders: true },
      });
    });

    it('throws NotFoundException when missing', async () => {
      mockPrisma.customer.findUnique.mockResolvedValue(null);
      await expect(service.findOne(99)).rejects.toThrow(NotFoundException);
    });
  });

  it('create() passes the DTO to Prisma', async () => {
    mockPrisma.customer.create.mockResolvedValue(customer);
    await service.create({ fullName: 'John Doe' });
    expect(mockPrisma.customer.create).toHaveBeenCalledWith({
      data: { fullName: 'John Doe' },
    });
  });

  describe('update()', () => {
    it('updates an existing customer', async () => {
      mockPrisma.customer.findUnique.mockResolvedValue(customer);
      mockPrisma.customer.update.mockResolvedValue({
        ...customer,
        fullName: 'Jane',
      });
      await service.update(1, { fullName: 'Jane' });
      expect(mockPrisma.customer.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { fullName: 'Jane' },
      });
    });

    it('throws NotFoundException when missing', async () => {
      mockPrisma.customer.findUnique.mockResolvedValue(null);
      await expect(service.update(1, {})).rejects.toThrow(NotFoundException);
      expect(mockPrisma.customer.update).not.toHaveBeenCalled();
    });
  });

  describe('remove()', () => {
    it('deletes an existing customer', async () => {
      mockPrisma.customer.findUnique.mockResolvedValue(customer);
      mockPrisma.customer.delete.mockResolvedValue(customer);
      await service.remove(1);
      expect(mockPrisma.customer.delete).toHaveBeenCalledWith({
        where: { id: 1 },
      });
    });

    it('throws NotFoundException when missing', async () => {
      mockPrisma.customer.findUnique.mockResolvedValue(null);
      await expect(service.remove(1)).rejects.toThrow(NotFoundException);
      expect(mockPrisma.customer.delete).not.toHaveBeenCalled();
    });
  });
});
