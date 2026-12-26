import { BadRequestException } from '@nestjs/common';
import { UploadController } from './upload.controller';
import { UploadService } from './upload.service';
import { ROLES_KEY } from '../decorators/roles.decorator';

describe('UploadController', () => {
  const service = {
    uploadProductImage: jest.fn(),
    deleteProductImage: jest.fn(),
  };
  const controller = new UploadController(service as unknown as UploadService);

  it('uploadProductImage() forwards buffer and mimetype', async () => {
    const file = {
      buffer: Buffer.from('img'),
      mimetype: 'image/png',
    } as Express.Multer.File;

    await controller.uploadProductImage(5, file);

    expect(service.uploadProductImage).toHaveBeenCalledWith(
      5,
      file.buffer,
      'image/png',
    );
  });

  it('deleteProductImage() delegates', async () => {
    await controller.deleteProductImage(5);
    expect(service.deleteProductImage).toHaveBeenCalledWith(5);
  });

  it('uploadProductImage() rejects a request without a file (400, not 500)', () => {
    expect(() =>
      controller.uploadProductImage(
        5,
        undefined as unknown as Express.Multer.File,
      ),
    ).toThrow(BadRequestException);
  });

  it('is restricted to ADMIN / SUPER_ADMIN (STAFF cannot change product images)', () => {
    expect(Reflect.getMetadata(ROLES_KEY, UploadController)).toEqual([
      'ADMIN',
      'SUPER_ADMIN',
    ]);
  });
});
