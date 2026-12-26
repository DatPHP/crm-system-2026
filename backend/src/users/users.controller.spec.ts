type UploadCallback = (error: unknown, result?: unknown) => void;
let uploadOutcome: { error?: unknown; result?: unknown } = {};

jest.mock('cloudinary', () => ({
  v2: {
    uploader: {
      upload_stream: jest.fn((_opts: unknown, cb: UploadCallback) => ({
        end: () => cb(uploadOutcome.error, uploadOutcome.result),
      })),
    },
  },
}));

import { createTenantContextMock } from '../tenant/tenant-context.mock';
import { v2 as cloudinary } from 'cloudinary';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

describe('UsersController', () => {
  const service = {
    getProfile: jest.fn(),
    updateProfile: jest.fn(),
    updateAvatar: jest.fn().mockResolvedValue({ avatar: 'url' }),
    changePassword: jest.fn(),
    listMembers: jest.fn(),
    inviteMember: jest.fn(),
    setMemberStatus: jest.fn(),
  };
  const controller = new UsersController(
    service as unknown as UsersService,
    createTenantContextMock(12),
  );
  const user = { id: 3, role: 'STAFF' };
  const file = { buffer: Buffer.from('img') } as Express.Multer.File;

  beforeEach(() => jest.clearAllMocks());

  it('team endpoints delegate with the current user as actor', async () => {
    const actor = { id: 3, role: 'ADMIN' };
    await controller.listMembers();
    expect(service.listMembers).toHaveBeenCalled();

    const dto = { name: 'S', email: 's@a.c', password: 'password123' };
    await controller.inviteMember(dto, actor);
    expect(service.inviteMember).toHaveBeenCalledWith(dto, actor);

    await controller.setMemberStatus(9, { isActive: false }, actor);
    expect(service.setMemberStatus).toHaveBeenCalledWith(9, false, actor);
  });

  it('profile and password calls use the current user id', async () => {
    await controller.getProfile(user);
    await controller.updateProfile(user, { name: 'New' });
    await controller.changePassword(user, {
      currentPassword: 'old12345',
      newPassword: 'new12345',
    });

    expect(service.getProfile).toHaveBeenCalledWith(3);
    expect(service.updateProfile).toHaveBeenCalledWith(3, { name: 'New' });
    expect(service.changePassword).toHaveBeenCalledWith(3, {
      currentPassword: 'old12345',
      newPassword: 'new12345',
    });
  });

  it('updateAvatar() uploads to the tenant avatar folder and saves the secure URL', async () => {
    uploadOutcome = { result: { secure_url: 'https://cdn/avatar.jpg' } };

    await controller.updateAvatar(user, file);

    expect(cloudinary.uploader.upload_stream).toHaveBeenCalledWith(
      expect.objectContaining({ folder: 'crm/12/avatars' }),
      expect.any(Function),
    );
    expect(service.updateAvatar).toHaveBeenCalledWith(
      3,
      'https://cdn/avatar.jpg',
    );
  });

  it('updateAvatar() propagates upload errors without saving', async () => {
    uploadOutcome = { error: new Error('upload failed') };

    await expect(controller.updateAvatar(user, file)).rejects.toThrow(
      'upload failed',
    );
    expect(service.updateAvatar).not.toHaveBeenCalled();
  });
});
