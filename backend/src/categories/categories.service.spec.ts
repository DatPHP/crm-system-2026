import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { CategoriesService } from './categories.service';
import { PrismaService } from '../prisma/prisma.service';
import { CacheService } from '../cache/cache.service';

const mockPrisma = {
  category: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  product: { count: jest.fn() },
};

const mockCache = {
  del: jest.fn().mockResolvedValue(undefined),
  getOrSet: jest.fn(),
};

const category = { id: 1, name: 'Phones', slug: 'phones', parentId: null };

describe('CategoriesService', () => {
  let service: CategoriesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CategoriesService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: CacheService, useValue: mockCache },
      ],
    }).compile();

    service = module.get(CategoriesService);
    jest.clearAllMocks();
    mockCache.getOrSet.mockImplementation(
      (_k: string, _t: number, fetcher: () => Promise<unknown>) => fetcher(),
    );
  });

  describe('findAll()', () => {
    it('reads through the categories:all cache key', async () => {
      mockPrisma.category.findMany.mockResolvedValue([category]);

      await expect(service.findAll()).resolves.toEqual([category]);
      expect(mockCache.getOrSet).toHaveBeenCalledWith(
        'categories:all',
        CacheService.TTL.CATEGORIES,
        expect.any(Function),
      );
    });
  });

  describe('findOne()', () => {
    it('returns the category', async () => {
      mockPrisma.category.findUnique.mockResolvedValue(category);
      await expect(service.findOne(1)).resolves.toEqual(category);
      expect(mockCache.getOrSet).toHaveBeenCalledWith(
        'categories:1',
        CacheService.TTL.CATEGORIES,
        expect.any(Function),
      );
    });

    it('throws NotFoundException when missing', async () => {
      mockPrisma.category.findUnique.mockResolvedValue(null);
      await expect(service.findOne(99)).rejects.toThrow(NotFoundException);
    });
  });

  describe('create()', () => {
    it('generates a slug from the name', async () => {
      mockPrisma.category.findFirst.mockResolvedValue(null);
      mockPrisma.category.create.mockResolvedValue(category);

      await service.create({ name: 'Smart Phones & Tablets!' });

      expect(mockPrisma.category.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ slug: 'smart-phones-tablets' }),
      });
      expect(mockCache.del).toHaveBeenCalledWith('categories:all');
    });

    it('uses the provided slug and invalidates the parent', async () => {
      mockPrisma.category.findFirst.mockResolvedValue(null);
      mockPrisma.category.create.mockResolvedValue(category);
      mockPrisma.category.findUnique.mockResolvedValue({
        id: 5,
        parentId: null,
      });

      await service.create({ name: 'Phones', slug: 'custom', parentId: 5 });

      expect(mockPrisma.category.findFirst).toHaveBeenCalledWith({
        where: { slug: 'custom' },
      });
      expect(mockCache.del).toHaveBeenCalledWith('categories:5');
    });

    it('throws ConflictException when slug exists', async () => {
      mockPrisma.category.findFirst.mockResolvedValue(category);
      await expect(service.create({ name: 'Phones' })).rejects.toThrow(
        ConflictException,
      );
      expect(mockPrisma.category.create).not.toHaveBeenCalled();
    });
  });

  describe('update()', () => {
    it('throws NotFoundException when missing', async () => {
      mockPrisma.category.findUnique.mockResolvedValue(null);
      await expect(service.update(1, { name: 'x' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('regenerates slug from new name and invalidates caches', async () => {
      mockPrisma.category.findUnique
        .mockResolvedValueOnce({ ...category, parentId: 2 }) // existing
        .mockResolvedValueOnce({ id: 3, parentId: null }); // new parent
      mockPrisma.category.findFirst.mockResolvedValue(null);
      mockPrisma.category.update.mockResolvedValue(category);

      await service.update(1, { name: 'New Name', parentId: 3 });

      expect(mockPrisma.category.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { name: 'New Name', slug: 'new-name', parentId: 3 },
      });
      expect(mockCache.del).toHaveBeenCalledWith('categories:all');
      expect(mockCache.del).toHaveBeenCalledWith('categories:1');
      expect(mockCache.del).toHaveBeenCalledWith('categories:2');
      expect(mockCache.del).toHaveBeenCalledWith('categories:3');
    });

    it('rejects a parent from another company (404)', async () => {
      mockPrisma.category.findUnique
        .mockResolvedValueOnce(category)
        .mockResolvedValueOnce(null);
      mockPrisma.category.findFirst.mockResolvedValue(null);

      await expect(service.update(1, { parentId: 99 })).rejects.toThrow(
        'Parent category not found',
      );
      expect(mockPrisma.category.update).not.toHaveBeenCalled();
    });

    it('rejects making a category its own parent', async () => {
      mockPrisma.category.findUnique.mockResolvedValueOnce(category);
      await expect(service.update(1, { parentId: 1 })).rejects.toThrow(
        'own parent',
      );
    });

    it('rejects moving a category under its own descendant (cycle)', async () => {
      mockPrisma.category.findUnique
        .mockResolvedValueOnce(category) // existing #1
        .mockResolvedValueOnce({ id: 4, parentId: 1 }) // #4 is a child of #1
        .mockResolvedValueOnce({ id: 1, parentId: null }); // walk reaches #1
      await expect(service.update(1, { parentId: 4 })).rejects.toThrow(
        'own descendant',
      );
      expect(mockPrisma.category.update).not.toHaveBeenCalled();
    });

    it('rejects renaming to a slug already used in the company (409)', async () => {
      mockPrisma.category.findUnique.mockResolvedValueOnce(category);
      mockPrisma.category.findFirst.mockResolvedValue({ id: 2 });
      await expect(service.update(1, { slug: 'taken' })).rejects.toThrow(
        ConflictException,
      );
    });

    it('updates description only, without touching slug', async () => {
      mockPrisma.category.findUnique.mockResolvedValue(category);
      mockPrisma.category.update.mockResolvedValue(category);

      await service.update(1, { description: '' });

      expect(mockPrisma.category.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { description: '' },
      });
    });
  });

  describe('remove()', () => {
    it('throws NotFoundException when missing', async () => {
      mockPrisma.category.findUnique.mockResolvedValue(null);
      await expect(service.remove(1)).rejects.toThrow(NotFoundException);
    });

    it('refuses to delete a category that has products', async () => {
      mockPrisma.category.findUnique.mockResolvedValue(category);
      mockPrisma.product.count.mockResolvedValue(3);
      await expect(service.remove(1)).rejects.toThrow(ConflictException);
      expect(mockPrisma.category.delete).not.toHaveBeenCalled();
    });

    it('deletes and invalidates caches', async () => {
      mockPrisma.category.findUnique.mockResolvedValue({
        ...category,
        parentId: 7,
      });
      mockPrisma.product.count.mockResolvedValue(0);
      mockPrisma.category.delete.mockResolvedValue(category);

      await expect(service.remove(1)).resolves.toEqual(category);
      expect(mockCache.del).toHaveBeenCalledWith('categories:all');
      expect(mockCache.del).toHaveBeenCalledWith('categories:1');
      expect(mockCache.del).toHaveBeenCalledWith('categories:7');
    });
  });
});
