import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { UploadService } from './upload.service';
import { PrismaService } from '../prisma/prisma.service';
import { TenantContext } from '../tenant/tenant-context.service';
import { createTenantContextMock } from '../tenant/tenant-context.mock';
import { CacheService } from '../cache/cache.service';

type UploadCallback = (error: unknown, result?: unknown) => void;

const streamEnd = jest.fn();
let uploadOutcome: { error?: unknown; result?: unknown } = {};

jest.mock('cloudinary', () => ({
  v2: {
    uploader: {
      upload_stream: jest.fn((_opts: unknown, cb: UploadCallback) => ({
        end: (buf: Buffer) => {
          streamEnd(buf);
          cb(uploadOutcome.error, uploadOutcome.result);
        },
      })),
      destroy: jest.fn().mockResolvedValue({ result: 'ok' }),
    },
    url: jest.fn().mockReturnValue('https://cdn/thumb.jpg'),
  },
}));
import { v2 as cloudinary } from 'cloudinary';

const mockPrisma = {
  product: { findUnique: jest.fn(), update: jest.fn() },
};

const mockCache = { delPattern: jest.fn().mockResolvedValue(undefined) };

const buffer = Buffer.from('img');

describe('UploadService', () => {
  let service: UploadService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UploadService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: TenantContext, useValue: createTenantContextMock(12) },
        { provide: CacheService, useValue: mockCache },
      ],
    }).compile();

    service = module.get(UploadService);
    jest.clearAllMocks();
    uploadOutcome = {
      result: {
        public_id: 'crm-products/abc',
        secure_url: 'https://cdn/abc.jpg',
      },
    };
  });

  describe('uploadImage()', () => {
    it('streams the buffer to the given folder with transformations', async () => {
      await expect(service.uploadImage(buffer, 'avatars')).resolves.toEqual(
        uploadOutcome.result,
      );
      expect(cloudinary.uploader.upload_stream).toHaveBeenCalledWith(
        expect.objectContaining({ folder: 'avatars' }),
        expect.any(Function),
      );
      expect(streamEnd).toHaveBeenCalledWith(buffer);
    });

    it('rejects when Cloudinary returns an error', async () => {
      uploadOutcome = { error: new Error('quota exceeded') };
      await expect(service.uploadImage(buffer, 'x')).rejects.toThrow(
        'quota exceeded',
      );
    });
  });

  it('deleteImage() destroys the asset', async () => {
    await service.deleteImage('crm-products/old');
    expect(cloudinary.uploader.destroy).toHaveBeenCalledWith(
      'crm-products/old',
    );
  });

  describe('uploadProductImage()', () => {
    it('rejects unsupported mime types before touching the DB', async () => {
      await expect(
        service.uploadProductImage(1, buffer, 'application/pdf'),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.product.findUnique).not.toHaveBeenCalled();
    });

    it('rejects when the product does not exist', async () => {
      mockPrisma.product.findUnique.mockResolvedValue(null);
      await expect(
        service.uploadProductImage(1, buffer, 'image/png'),
      ).rejects.toThrow('Product not found');
    });

    it('replaces the old image and saves new URLs', async () => {
      mockPrisma.product.findUnique.mockResolvedValue({
        id: 1,
        imagePublicId: 'crm-products/old',
      });
      mockPrisma.product.update.mockResolvedValue({ id: 1 });

      const result = await service.uploadProductImage(1, buffer, 'image/jpeg');

      expect(cloudinary.uploader.destroy).toHaveBeenCalledWith(
        'crm-products/old',
      );
      expect(mockPrisma.product.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: {
          image: 'https://cdn/abc.jpg',
          imagePublicId: 'crm-products/abc',
          thumbnail: 'https://cdn/thumb.jpg',
        },
        include: { category: true },
      });
      // Ảnh của mỗi công ty nằm trong thư mục riêng
      expect(cloudinary.uploader.upload_stream).toHaveBeenCalledWith(
        expect.objectContaining({ folder: 'crm/12/products' }),
        expect.any(Function),
      );
      expect(mockCache.delPattern).toHaveBeenCalledWith('products:*');
      expect(result).toEqual({
        message: 'Image uploaded successfully',
        image: 'https://cdn/abc.jpg',
        thumbnail: 'https://cdn/thumb.jpg',
        product: { id: 1 },
      });
    });

    it('does not delete anything when the product had no image', async () => {
      mockPrisma.product.findUnique.mockResolvedValue({
        id: 1,
        imagePublicId: null,
      });
      mockPrisma.product.update.mockResolvedValue({ id: 1 });

      await service.uploadProductImage(1, buffer, 'image/webp');

      expect(cloudinary.uploader.destroy).not.toHaveBeenCalled();
    });
  });

  describe('deleteProductImage()', () => {
    it('rejects when the product does not exist', async () => {
      mockPrisma.product.findUnique.mockResolvedValue(null);
      await expect(service.deleteProductImage(1)).rejects.toThrow(
        'Product not found',
      );
    });

    it('rejects when the product has no image', async () => {
      mockPrisma.product.findUnique.mockResolvedValue({
        id: 1,
        imagePublicId: null,
      });
      await expect(service.deleteProductImage(1)).rejects.toThrow(
        'Product has no image',
      );
    });

    it('deletes the asset and clears image fields', async () => {
      mockPrisma.product.findUnique.mockResolvedValue({
        id: 1,
        imagePublicId: 'crm-products/abc',
      });
      mockPrisma.product.update.mockResolvedValue({ id: 1, image: null });

      await service.deleteProductImage(1);

      expect(cloudinary.uploader.destroy).toHaveBeenCalledWith(
        'crm-products/abc',
      );
      expect(mockPrisma.product.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { image: null, imagePublicId: null, thumbnail: null },
      });
    });
  });
});
