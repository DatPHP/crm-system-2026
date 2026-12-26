/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access -- jest matchers (expect.any/objectContaining) and mock.calls are typed any */
import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import {
  ConflictException,
  ForbiddenException,
  GoneException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { MailService } from '../mail/mail.service';
import { TenantContext } from '../tenant/tenant-context.service';
import { createTenantContextMock } from '../tenant/tenant-context.mock';

// ─── MOCK BCRYPT toàn bộ module ───────────────────────
jest.mock('bcrypt', () => ({
  hash: jest.fn().mockResolvedValue('hashedPassword123'),
  compare: jest.fn().mockResolvedValue(true),
}));
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

// ─── MOCK DATA ────────────────────────────────────────
const tenant = {
  id: 3,
  name: 'Acme',
  slug: 'acme',
  plan: 'FREE',
  isActive: true,
};
const mockUser = {
  id: 1,
  name: 'Test User',
  email: 'test@gmail.com',
  password: 'hashedPassword123',
  role: 'ADMIN',
  avatar: null,
  isActive: true,
  isPlatformAdmin: false,
  tenantId: 3,
  tenant,
  createdAt: new Date(),
  updatedAt: new Date(),
};

// ─── MOCK SERVICES ────────────────────────────────────
const mockUsersService = {
  findByEmail: jest.fn(),
  findById: jest.fn(),
};

const mockJwtService = {
  sign: jest.fn().mockReturnValue('mock-jwt-token'),
};

const mockConfigService = {
  get: jest.fn().mockReturnValue('test-secret'),
};

const tx = {
  user: { findFirst: jest.fn(), create: jest.fn() },
  tenant: { findUnique: jest.fn(), create: jest.fn() },
  tenantSequence: { create: jest.fn() },
};

const mockPrismaService = {
  refreshToken: {
    create: jest.fn(),
    findUnique: jest.fn(),
    delete: jest.fn(),
    deleteMany: jest.fn(),
  },
  passwordResetToken: {
    upsert: jest.fn(),
    findUnique: jest.fn(),
    delete: jest.fn(),
  },
  user: { update: jest.fn(), findUnique: jest.fn() },
  $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
};

const mockMailService = {
  sendMail: jest.fn(),
  sendWelcomeEmail: jest.fn().mockResolvedValue({}),
  sendPasswordResetEmail: jest.fn().mockResolvedValue({}),
  sendResetPassword: jest.fn().mockResolvedValue(undefined),
};

// ─── TEST SUITE ───────────────────────────────────────
describe('AuthService', () => {
  let service: AuthService;
  let tenantContext: ReturnType<typeof createTenantContextMock>;

  beforeEach(async () => {
    tenantContext = createTenantContextMock(null);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: mockUsersService },
        { provide: JwtService, useValue: mockJwtService },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: MailService, useValue: mockMailService },
        { provide: TenantContext, useValue: tenantContext },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    jest.clearAllMocks();

    // Reset bcrypt mocks về default sau mỗi test
    (bcrypt.hash as jest.Mock).mockResolvedValue('hashedPassword123');
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);
  });

  // ─── REGISTER (cũ) ────────────────────────────────────
  describe('register()', () => {
    it('is disabled: nobody can self-join an existing company', () => {
      expect(() => service.register()).toThrow(GoneException);
    });
  });

  // ─── REGISTER COMPANY ─────────────────────────────────
  describe('registerCompany()', () => {
    const dto = {
      companyName: 'Công ty Đức Anh',
      name: 'Owner',
      email: 'Owner@Acme.com',
      password: 'password123',
    };

    beforeEach(() => {
      tx.user.findFirst.mockResolvedValue(null);
      tx.tenant.findUnique.mockResolvedValue(null);
      tx.tenant.create.mockResolvedValue({ ...tenant, id: 9 });
      tx.user.create.mockResolvedValue({
        ...mockUser,
        id: 50,
        role: 'SUPER_ADMIN',
        tenantId: 9,
        tenant: { ...tenant, id: 9, name: 'Công ty Đức Anh' },
      });
    });

    it('creates tenant + order sequence + SUPER_ADMIN in one transaction', async () => {
      const result = await service.registerCompany(dto);

      expect(mockPrismaService.$transaction).toHaveBeenCalledTimes(1);
      expect(tenantContext.runWithoutTenant).toHaveBeenCalled();
      expect(tx.tenant.create).toHaveBeenCalledWith({
        data: {
          name: 'Công ty Đức Anh',
          slug: 'cong-ty-duc-anh',
          plan: 'FREE',
        },
      });
      expect(tx.tenantSequence.create).toHaveBeenCalledWith({
        data: { tenantId: 9, name: 'order', value: 0 },
      });
      expect(tx.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tenantId: 9,
            email: 'owner@acme.com',
            password: 'hashedPassword123',
            role: 'SUPER_ADMIN',
          }),
        }),
      );
      expect(result.user.role).toBe('SUPER_ADMIN');
      expect(result.user.tenant).toEqual(
        expect.objectContaining({ id: 9, name: 'Công ty Đức Anh' }),
      );
      expect(result.accessToken).toBe('mock-jwt-token');
    });

    it('puts tenantId + isPlatformAdmin into the JWT and the refresh token', async () => {
      await service.registerCompany(dto);
      expect(mockJwtService.sign).toHaveBeenCalledWith(
        {
          sub: 50,
          email: mockUser.email,
          role: 'SUPER_ADMIN',
          tenantId: 9,
          isPlatformAdmin: false,
        },
        { expiresIn: '15m' },
      );
      expect(mockPrismaService.refreshToken.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ userId: 50, tenantId: 9 }),
      });
    });

    it('rejects an email that already exists anywhere (case-insensitive)', async () => {
      tx.user.findFirst.mockResolvedValue({ id: 1 });
      await expect(service.registerCompany(dto)).rejects.toThrow(
        ConflictException,
      );
      expect(tx.user.findFirst).toHaveBeenCalledWith({
        where: { email: { equals: 'owner@acme.com', mode: 'insensitive' } },
      });
      expect(tx.tenant.create).not.toHaveBeenCalled();
    });

    it('maps a concurrent unique violation (P2002) to 409', async () => {
      (mockPrismaService.$transaction as jest.Mock).mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('dup', {
          code: 'P2002',
          clientVersion: 'x',
        }),
      );
      await expect(service.registerCompany(dto)).rejects.toThrow(
        ConflictException,
      );
    });

    it('adds a random suffix when the slug is taken', async () => {
      tx.tenant.findUnique.mockResolvedValueOnce({ id: 1 });
      await service.registerCompany(dto);
      const slug = (
        tx.tenant.create.mock.calls[0][0] as { data: { slug: string } }
      ).data.slug;
      expect(slug).toMatch(/^cong-ty-duc-anh-[a-f0-9]{6}$/);
    });

    it('hashes the password before saving', async () => {
      await service.registerCompany(dto);
      expect(bcrypt.hash).toHaveBeenCalledWith(dto.password, 10);
    });
  });

  // ─── LOGIN ────────────────────────────────────────────
  describe('login()', () => {
    const loginDto = {
      email: 'test@gmail.com',
      password: 'password123',
    };

    it('should login successfully with correct credentials', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.login(loginDto);

      expect(result.message).toBe('Login successful');
      expect(result.accessToken).toBeDefined();
      expect(result.user.email).toBe(loginDto.email);
      expect(result.user.tenant).toEqual({
        id: 3,
        name: 'Acme',
        slug: 'acme',
        plan: 'FREE',
      });
      // user được tra bằng bypass (chưa biết tenant)
      expect(tenantContext.runWithoutTenant).toHaveBeenCalled();
      expect(mockJwtService.sign).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: 3, isPlatformAdmin: false }),
        { expiresIn: '15m' },
      );
    });

    it('should throw UnauthorizedException if user not found', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);

      await expect(service.login(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException if password wrong', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false); // password sai

      await expect(service.login(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('wrong password on a suspended tenant still says 401 (no status leak)', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        ...mockUser,
        tenant: { ...tenant, isActive: false },
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);
      await expect(service.login(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects a suspended tenant with 403 TENANT_SUSPENDED', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        ...mockUser,
        tenant: { ...tenant, isActive: false },
      });
      await expect(service.login(loginDto)).rejects.toMatchObject({
        response: { code: 'TENANT_SUSPENDED' },
      });
      expect(mockPrismaService.refreshToken.create).not.toHaveBeenCalled();
    });

    it('rejects a deactivated user with 403 USER_DEACTIVATED', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        ...mockUser,
        isActive: false,
      });
      await expect(service.login(loginDto)).rejects.toThrow(ForbiddenException);
      await expect(service.login(loginDto)).rejects.toMatchObject({
        response: { code: 'USER_DEACTIVATED' },
      });
    });
  });

  // ─── REFRESH ──────────────────────────────────────────
  describe('refresh()', () => {
    const future = () => new Date(Date.now() + 7 * 86_400_000);

    beforeEach(() => {
      mockPrismaService.refreshToken.deleteMany.mockResolvedValue({ count: 1 });
    });

    it('should refresh token successfully', async () => {
      mockPrismaService.refreshToken.findUnique.mockResolvedValue({
        id: 1,
        token: 'valid-refresh-token',
        userId: 1,
        tenantId: 3,
        expiresAt: future(),
      });
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.refresh('valid-refresh-token');

      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();
      expect(mockPrismaService.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: { id: 1 },
      });
    });

    it('a token already claimed by a parallel request → 401, not a 500', async () => {
      mockPrismaService.refreshToken.findUnique.mockResolvedValue({
        id: 1,
        token: 'raced',
        userId: 1,
        tenantId: 3,
        expiresAt: future(),
      });
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
      // request kia đã xoá token trước
      mockPrismaService.refreshToken.deleteMany.mockResolvedValue({ count: 0 });

      await expect(service.refresh('raced')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(mockPrismaService.refreshToken.create).not.toHaveBeenCalled();
      expect(mockPrismaService.refreshToken.delete).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedException if token not found', async () => {
      mockPrismaService.refreshToken.findUnique.mockResolvedValue(null);

      await expect(service.refresh('invalid-token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException if token expired', async () => {
      mockPrismaService.refreshToken.findUnique.mockResolvedValue({
        id: 1,
        token: 'expired-token',
        userId: 1,
        tenantId: 3,
        expiresAt: new Date(Date.now() - 86_400_000),
      });

      await expect(service.refresh('expired-token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects a token issued for another tenant', async () => {
      mockPrismaService.refreshToken.findUnique.mockResolvedValue({
        id: 1,
        userId: 1,
        tenantId: 99,
        expiresAt: future(),
      });
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
      await expect(service.refresh('t')).rejects.toThrow(UnauthorizedException);
      expect(mockPrismaService.refreshToken.create).not.toHaveBeenCalled();
    });

    it('refuses to refresh for a suspended tenant (403)', async () => {
      mockPrismaService.refreshToken.findUnique.mockResolvedValue({
        id: 1,
        userId: 1,
        tenantId: 3,
        expiresAt: future(),
      });
      mockPrismaService.user.findUnique.mockResolvedValue({
        ...mockUser,
        tenant: { ...tenant, isActive: false },
      });
      await expect(service.refresh('t')).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── LOGOUT ───────────────────────────────────────────
  describe('logout()', () => {
    it('should logout successfully', async () => {
      mockPrismaService.refreshToken.deleteMany.mockResolvedValue({ count: 1 });

      const result = await service.logout('some-refresh-token');

      expect(result.message).toBe('Logged out successfully');
      expect(mockPrismaService.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: { token: 'some-refresh-token' },
      });
    });
  });

  // ─── FORGOT PASSWORD ──────────────────────────────────
  describe('forgotPassword()', () => {
    it('returns the generic message without revealing unknown emails', async () => {
      mockUsersService.findByEmail.mockResolvedValue(null);

      const result = await service.forgotPassword('nobody@gmail.com');

      expect(result.message).toBe('If email exists, reset link has been sent');
      expect(
        mockPrismaService.passwordResetToken.upsert,
      ).not.toHaveBeenCalled();
      expect(mockMailService.sendResetPassword).not.toHaveBeenCalled();
    });

    it('stores only the token hash (15 min expiry) and emails the raw token', async () => {
      mockUsersService.findByEmail.mockResolvedValue(mockUser);
      const before = Date.now();

      await service.forgotPassword(mockUser.email);

      const upsertArgs = mockPrismaService.passwordResetToken.upsert.mock
        .calls[0][0] as {
        where: { userId: number };
        create: { token: string; expiresAt: Date };
      };
      const rawToken = mockMailService.sendResetPassword.mock
        .calls[0][2] as string;

      expect(upsertArgs.where).toEqual({ userId: mockUser.id });
      expect(rawToken).toMatch(/^[a-f0-9]{64}$/);
      expect(upsertArgs.create.token).toBe(sha256(rawToken));
      const ttl = upsertArgs.create.expiresAt.getTime() - before;
      expect(ttl).toBeGreaterThan(14 * 60 * 1000);
      expect(ttl).toBeLessThanOrEqual(15 * 60 * 1000 + 1000);
      expect(mockMailService.sendResetPassword).toHaveBeenCalledWith(
        mockUser.name,
        mockUser.email,
        rawToken,
      );
    });
  });

  // ─── RESET PASSWORD ───────────────────────────────────
  describe('resetPassword()', () => {
    it('rejects an unknown token, looked up by its sha256 hash', async () => {
      mockPrismaService.passwordResetToken.findUnique.mockResolvedValue(null);

      await expect(service.resetPassword('raw', 'newpass123')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(
        mockPrismaService.passwordResetToken.findUnique,
      ).toHaveBeenCalledWith({
        where: { token: sha256('raw') },
      });
    });

    it('rejects an expired token', async () => {
      mockPrismaService.passwordResetToken.findUnique.mockResolvedValue({
        id: 1,
        userId: 1,
        expiresAt: new Date(Date.now() - 1000),
      });

      await expect(service.resetPassword('raw', 'newpass123')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(mockPrismaService.user.update).not.toHaveBeenCalled();
    });

    it('saves the hashed password, deletes the token and revokes sessions', async () => {
      mockPrismaService.passwordResetToken.findUnique.mockResolvedValue({
        id: 5,
        userId: 1,
        expiresAt: new Date(Date.now() + 60_000),
      });

      const result = await service.resetPassword('raw', 'newpass123');

      expect(bcrypt.hash).toHaveBeenCalledWith('newpass123', 10);
      expect(mockPrismaService.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { password: 'hashedPassword123' },
      });
      expect(tenantContext.runWithoutTenant).toHaveBeenCalled();
      expect(mockPrismaService.passwordResetToken.delete).toHaveBeenCalledWith({
        where: { id: 5 },
      });
      expect(mockPrismaService.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: { userId: 1 },
      });
      expect(result.message).toBe('Password reset successfully');
    });
  });
});
