/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access -- jest matchers (expect.any/objectContaining) and mock.calls are typed any */
import { EventsGateway } from '../gateway/events.gateway';
import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { TenantContext } from '../tenant/tenant-context.service';
import { createTenantContextMock } from '../tenant/tenant-context.mock';
import { MailService } from '../mail/mail.service';
import * as bcrypt from 'bcrypt';

jest.mock('bcrypt', () => ({
  compare: jest.fn(),
  hash: jest.fn(),
}));

const mockUser = {
  id: 1,
  name: 'John Doe',
  email: 'john@example.com',
  password: 'hashedPassword123',
  role: 'ADMIN',
  avatar: 'http://example.com/avatar.jpg',
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockPrismaService = {
  user: {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  refreshToken: { deleteMany: jest.fn() },
};

const mockMail = { sendWelcomeEmail: jest.fn().mockResolvedValue(undefined) };

const mockGateway = { disconnectUser: jest.fn() };

describe('UsersService', () => {
  let service: UsersService;
  let tenantContext: ReturnType<typeof createTenantContextMock>;

  beforeEach(async () => {
    tenantContext = createTenantContextMock(1);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: TenantContext, useValue: tenantContext },
        { provide: MailService, useValue: mockMail },
        { provide: EventsGateway, useValue: mockGateway },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
    jest.clearAllMocks();
  });

  describe('findByEmail()', () => {
    it('should find user by email', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.findByEmail('john@example.com');
      expect(result).toEqual(mockUser);
      expect(mockPrismaService.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'john@example.com' },
      });
    });
  });

  describe('findById()', () => {
    it('should find user by id with select options', async () => {
      const selectedUser = {
        id: mockUser.id,
        name: mockUser.name,
        email: mockUser.email,
        role: mockUser.role,
        avatar: mockUser.avatar,
      };
      mockPrismaService.user.findUnique.mockResolvedValue(selectedUser);

      const result = await service.findById(1);
      expect(result).toEqual(selectedUser);
      expect(mockPrismaService.user.findUnique).toHaveBeenCalledWith({
        where: { id: 1 },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          avatar: true,
          tenantId: true,
          isPlatformAdmin: true,
        },
      });
    });
  });

  describe('getProfile()', () => {
    it('should return user profile if found', async () => {
      const profileUser = {
        id: mockUser.id,
        name: mockUser.name,
        email: mockUser.email,
        role: mockUser.role,
        avatar: mockUser.avatar,
        isActive: mockUser.isActive,
        createdAt: mockUser.createdAt,
      };
      mockPrismaService.user.findUnique.mockResolvedValue(profileUser);

      const result = await service.getProfile(1);
      expect(result).toEqual(profileUser);
      expect(mockPrismaService.user.findUnique).toHaveBeenCalledWith({
        where: { id: 1 },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          avatar: true,
          isActive: true,
          isPlatformAdmin: true,
          createdAt: true,
          tenant: { select: { id: true, name: true, slug: true, plan: true } },
        },
      });
    });

    it('should throw NotFoundException if user profile not found', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);

      await expect(service.getProfile(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateProfile()', () => {
    it('should update user name and return selected fields', async () => {
      const dto = { name: 'Updated Name' };
      const updatedUser = {
        id: mockUser.id,
        name: 'Updated Name',
        email: mockUser.email,
        role: mockUser.role,
        avatar: mockUser.avatar,
      };
      mockPrismaService.user.update.mockResolvedValue(updatedUser);

      const result = await service.updateProfile(1, dto);
      expect(result).toEqual(updatedUser);
      expect(mockPrismaService.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { name: dto.name },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          avatar: true,
        },
      });
    });
  });

  describe('updateAvatar()', () => {
    it('should update user avatar and return selected fields', async () => {
      const newAvatarUrl = 'http://example.com/new-avatar.jpg';
      const updatedUser = {
        id: mockUser.id,
        name: mockUser.name,
        email: mockUser.email,
        role: mockUser.role,
        avatar: newAvatarUrl,
      };
      mockPrismaService.user.update.mockResolvedValue(updatedUser);

      const result = await service.updateAvatar(1, newAvatarUrl);
      expect(result).toEqual(updatedUser);
      expect(mockPrismaService.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { avatar: newAvatarUrl },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          avatar: true,
        },
      });
    });
  });

  describe('changePassword()', () => {
    const dto = {
      currentPassword: 'password123',
      newPassword: 'newPassword123',
    };

    it('should change password successfully when current password is correct', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (bcrypt.hash as jest.Mock).mockResolvedValue('newHashedPassword123');
      mockPrismaService.user.update.mockResolvedValue({});

      const result = await service.changePassword(1, dto);
      expect(result).toEqual({ message: 'Password changed successfully' });
      expect(bcrypt.compare).toHaveBeenCalledWith(
        dto.currentPassword,
        mockUser.password,
      );
      expect(bcrypt.hash).toHaveBeenCalledWith(dto.newPassword, 10);
      expect(mockPrismaService.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { password: 'newHashedPassword123' },
      });
    });

    it('should throw NotFoundException if user is not found', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);

      await expect(service.changePassword(999, dto)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw UnauthorizedException if current password is incorrect', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.changePassword(1, dto)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });
  // ═══════════════ TEAM MEMBERS ═══════════════
  describe('listMembers()', () => {
    it('lists members (tenant filter is applied by the Prisma extension)', async () => {
      mockPrismaService.user.findMany.mockResolvedValue([mockUser]);
      await expect(service.listMembers()).resolves.toEqual([mockUser]);
      const args = mockPrismaService.user.findMany.mock.calls[0][0] as {
        select: Record<string, boolean>;
      };
      expect(args.select).not.toHaveProperty('password');
    });
  });

  describe('inviteMember()', () => {
    const dto = {
      name: 'Staff One',
      email: 'Staff@Acme.com',
      password: 'password123',
    };
    const owner = { id: 1, role: 'SUPER_ADMIN', tenantName: 'Acme' };
    const admin = { id: 2, role: 'ADMIN', tenantName: 'Acme' };

    beforeEach(() => {
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed');
      mockPrismaService.user.findFirst.mockResolvedValue(null);
      mockPrismaService.user.create.mockResolvedValue({
        id: 10,
        name: 'Staff One',
        email: 'staff@acme.com',
        role: 'STAFF',
      });
    });

    it('creates a STAFF member by default, email normalised, password hashed', async () => {
      await service.inviteMember(dto, owner);
      expect(mockPrismaService.user.create).toHaveBeenCalledWith({
        data: {
          name: 'Staff One',
          email: 'staff@acme.com',
          password: 'hashed',
          role: 'STAFF',
        },
        select: expect.any(Object),
      });
      expect(mockMail.sendWelcomeEmail).toHaveBeenCalledWith(
        'Staff One',
        'staff@acme.com',
        'Acme',
        'STAFF',
      );
    });

    it('checks the email across ALL tenants via the controlled bypass', async () => {
      mockPrismaService.user.findFirst.mockResolvedValue({ id: 99 });
      await expect(service.inviteMember(dto, owner)).rejects.toThrow(
        ConflictException,
      );
      expect(tenantContext.runWithoutTenant).toHaveBeenCalled();
      expect(mockPrismaService.user.create).not.toHaveBeenCalled();
    });

    it('SUPER_ADMIN may invite an ADMIN', async () => {
      await service.inviteMember({ ...dto, role: 'ADMIN' }, owner);
      expect(mockPrismaService.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ role: 'ADMIN' }),
        }),
      );
    });

    it('ADMIN may only invite STAFF', async () => {
      await expect(
        service.inviteMember({ ...dto, role: 'ADMIN' }, admin),
      ).rejects.toThrow(ForbiddenException);
      await service.inviteMember(dto, admin);
      expect(mockPrismaService.user.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('setMemberStatus()', () => {
    const owner = { id: 1, role: 'SUPER_ADMIN' };
    const admin = { id: 2, role: 'ADMIN' };

    it('deactivates a member and revokes their refresh tokens', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        id: 5,
        role: 'STAFF',
      });
      mockPrismaService.user.update.mockResolvedValue({ id: 5 });
      await service.setMemberStatus(5, false, owner);
      expect(mockPrismaService.user.update).toHaveBeenCalledWith({
        where: { id: 5 },
        data: { isActive: false },
        select: expect.any(Object),
      });
      expect(mockPrismaService.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: { userId: 5 },
      });
      expect(mockGateway.disconnectUser).toHaveBeenCalledWith(5);
    });

    it('re-activating does not touch refresh tokens', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        id: 5,
        role: 'STAFF',
      });
      await service.setMemberStatus(5, true, owner);
      expect(mockPrismaService.refreshToken.deleteMany).not.toHaveBeenCalled();
      expect(mockGateway.disconnectUser).not.toHaveBeenCalled();
    });

    it('404 for a user outside my tenant (filtered out by the extension)', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);
      await expect(service.setMemberStatus(77, false, owner)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('cannot change own status', async () => {
      await expect(service.setMemberStatus(1, false, owner)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('nobody can deactivate the company owner', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        id: 1,
        role: 'SUPER_ADMIN',
      });
      await expect(service.setMemberStatus(1, false, admin)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('ADMIN cannot deactivate another ADMIN', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        id: 3,
        role: 'ADMIN',
      });
      await expect(service.setMemberStatus(3, false, admin)).rejects.toThrow(
        ForbiddenException,
      );
      expect(mockPrismaService.user.update).not.toHaveBeenCalled();
    });
  });
});
