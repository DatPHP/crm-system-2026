import { UploadController } from './upload.controller';
import { UploadService } from './upload.service';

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
});
