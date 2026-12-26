import { Test, TestingModule } from '@nestjs/testing';
import { ProductsService } from './products.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { CacheService } from 'src/cache/cache.service';

const mockProduct = {
  id: 1,
  title: 'iPhone 15',
  sku: 'IP15-001',
  price: 999,
  stockQuantity: 10,
  isActive: true,
  categoryId: 1,
  category: { id: 1, name: 'Electronics' },
};

const mockPrismaService = {
  product: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    count: jest.fn(),
  },
  category: { findUnique: jest.fn() },
};

// Thêm mock CacheService
const mockCacheService = {
  get: jest.fn().mockResolvedValue(null),
  set: jest.fn().mockResolvedValue(undefined),
  del: jest.fn().mockResolvedValue(undefined),
  delPattern: jest.fn().mockResolvedValue(undefined),
  getOrSet: jest.fn().mockImplementation((_key, _ttl, fetcher) => fetcher()),
};

describe('ProductsService', () => {
  let service: ProductsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductsService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: CacheService, useValue: mockCacheService },
      ],
    }).compile();

    service = module.get<ProductsService>(ProductsService);
    jest.clearAllMocks();
  });

  describe('findAll()', () => {
    it('should return paginated products', async () => {
      mockPrismaService.product.findMany.mockResolvedValue([mockProduct]);
      mockPrismaService.product.count.mockResolvedValue(1);

      const result = await service.findAll(undefined, undefined, {
        page: 1,
        limit: 10,
      });

      expect(result.data).toHaveLength(1);
      expect(result.meta.total).toBe(1);
      expect(mockCacheService.getOrSet).toHaveBeenCalledWith(
        'products:all:all:1:10',
        expect.any(Number),
        expect.any(Function),
      );
    });

    it('should filter by search', async () => {
      mockPrismaService.product.findMany.mockResolvedValue([mockProduct]);
      mockPrismaService.product.count.mockResolvedValue(1);

      await service.findAll('iPhone', undefined, { page: 1, limit: 10 });

      expect(mockPrismaService.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ OR: expect.any(Array) }),
        }),
      );
    });
  });

  describe('findOne()', () => {
    it('should return product by id', async () => {
      mockPrismaService.product.findUnique.mockResolvedValue(mockProduct);

      const result = await service.findOne(1);
      expect(result.sku).toBe('IP15-001');
      expect(mockCacheService.getOrSet).toHaveBeenCalledWith(
        'products:1',
        expect.any(Number),
        expect.any(Function),
      );
    });

    it('should throw NotFoundException', async () => {
      mockPrismaService.product.findUnique.mockResolvedValue(null);

      await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('create()', () => {
    const createDto = {
      title: 'iPhone 15',
      sku: 'IP15-001',
      price: 999,
      stockQuantity: 10,
      categoryId: 1,
    };

    it('should create product successfully', async () => {
      mockPrismaService.product.findFirst.mockResolvedValue(null); // SKU chưa tồn tại trong tenant
      mockPrismaService.product.create.mockResolvedValue(mockProduct);
      mockPrismaService.category.findUnique.mockResolvedValue({ id: 1 });

      const result = await service.create(createDto);
      expect(result.sku).toBe('IP15-001');

      expect(mockCacheService.delPattern).toHaveBeenCalledWith('products:*');
      expect(mockCacheService.del).toHaveBeenCalledWith('categories:all');
      expect(mockCacheService.del).toHaveBeenCalledWith(
        `categories:${createDto.categoryId}`,
      );
    });

    it('should throw ConflictException if SKU exists', async () => {
      mockPrismaService.product.findFirst.mockResolvedValue(mockProduct);

      await expect(service.create(createDto)).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('tenant FK validation', () => {
    it('create() rejects a categoryId of another company (404, nothing written)', async () => {
      mockPrismaService.product.findFirst.mockResolvedValue(null);
      mockPrismaService.category.findUnique.mockResolvedValue(null);

      await expect(
        service.create({
          title: 'X',
          sku: 'X-1',
          price: 1,
          stockQuantity: 1,
          categoryId: 999,
        }),
      ).rejects.toThrow('Category not found');
      expect(mockPrismaService.product.create).not.toHaveBeenCalled();
    });

    it('update() rejects moving a product to a foreign category', async () => {
      mockPrismaService.product.findUnique.mockResolvedValue(mockProduct);
      mockPrismaService.category.findUnique.mockResolvedValue(null);

      await expect(service.update(1, { categoryId: 999 })).rejects.toThrow(
        NotFoundException,
      );
      expect(mockPrismaService.product.update).not.toHaveBeenCalled();
    });

    it('update() rejects a SKU already used in the company (409)', async () => {
      mockPrismaService.product.findUnique.mockResolvedValue(mockProduct);
      mockPrismaService.product.findFirst.mockResolvedValue({ id: 2 });

      await expect(service.update(1, { sku: 'TAKEN' })).rejects.toThrow(
        ConflictException,
      );
      expect(mockPrismaService.product.findFirst).toHaveBeenCalledWith({
        where: { sku: 'TAKEN', NOT: { id: 1 } },
      });
      expect(mockPrismaService.product.update).not.toHaveBeenCalled();
    });
  });

  describe('remove()', () => {
    it('should delete product', async () => {
      mockPrismaService.product.findUnique.mockResolvedValue(mockProduct);
      mockPrismaService.product.delete.mockResolvedValue(mockProduct);

      const result = await service.remove(1);
      expect(result.id).toBe(1);

      expect(mockCacheService.delPattern).toHaveBeenCalledWith('products:*');
      expect(mockCacheService.del).toHaveBeenCalledWith('categories:all');
      expect(mockCacheService.del).toHaveBeenCalledWith(
        `categories:${mockProduct.categoryId}`,
      );
    });

    it('should throw NotFoundException if not found', async () => {
      mockPrismaService.product.findUnique.mockResolvedValue(null);

      await expect(service.remove(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('update()', () => {
    it('should update product successfully', async () => {
      mockPrismaService.product.findUnique.mockResolvedValue(mockProduct);
      mockPrismaService.product.update.mockResolvedValue(mockProduct);

      const dto = { title: 'New iPhone' };
      const result = await service.update(1, dto);
      expect(result.sku).toBe('IP15-001');

      expect(mockCacheService.delPattern).toHaveBeenCalledWith('products:*');
      expect(mockCacheService.del).toHaveBeenCalledWith('categories:all');
      expect(mockCacheService.del).toHaveBeenCalledWith(
        `categories:${mockProduct.categoryId}`,
      );
    });

    it('should throw NotFoundException if product not found', async () => {
      mockPrismaService.product.findUnique.mockResolvedValue(null);
      await expect(service.update(999, {})).rejects.toThrow(NotFoundException);
    });
  });
});
