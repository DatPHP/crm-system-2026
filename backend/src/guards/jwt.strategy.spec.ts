import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtStrategy } from './jwt.strategy';
import { UsersService } from '../users/users.service';
import { createTenantContextMock } from '../tenant/tenant-context.mock';

describe('JwtStrategy', () => {
  const usersService = { findAuthUser: jest.fn() };
  const payload = {
    sub: 1,
    email: 'a@b.c',
    role: 'ADMIN',
    tenantId: 7,
    isPlatformAdmin: false,
  };
  const activeUser = {
    id: 1,
    email: 'a@b.c',
    role: 'ADMIN',
    isActive: true,
    tenantId: 7,
    tenant: { id: 7, name: 'Acme', isActive: true },
  };
  const config = { get: jest.fn().mockReturnValue('test-secret') };
  let strategy: JwtStrategy;
  let tenantContext: ReturnType<typeof createTenantContextMock>;

  beforeEach(() => {
    jest.clearAllMocks();
    tenantContext = createTenantContextMock(null);
    strategy = new JwtStrategy(
      config as unknown as ConfigService,
      usersService as unknown as UsersService,
      tenantContext,
    );
  });

  it('reads JWT_SECRET from config', () => {
    expect(config.get).toHaveBeenCalledWith('JWT_SECRET');
  });

  it('returns the user and puts its tenant in the request context', async () => {
    usersService.findAuthUser.mockResolvedValue(activeUser);

    const result = await strategy.validate(payload);
    expect(result).toEqual(
      expect.objectContaining({ id: 1, tenantId: 7, tenantName: 'Acme' }),
    );
    expect(result).not.toHaveProperty('tenant');
    expect(usersService.findAuthUser).toHaveBeenCalledWith(1);
    // tra user bằng bypass, rồi gán tenant lấy từ DB vào context
    expect(tenantContext.runWithoutTenant).toHaveBeenCalled();
    expect(tenantContext.setTenantId).toHaveBeenCalledWith(7);
  });

  it('throws UnauthorizedException when the user no longer exists', async () => {
    usersService.findAuthUser.mockResolvedValue(null);
    await expect(strategy.validate({ ...payload, sub: 99 })).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rejects tokens without tenantId (pre Phase C) or for another tenant', async () => {
    usersService.findAuthUser.mockResolvedValue(activeUser);
    await expect(
      strategy.validate({
        ...payload,
        tenantId: undefined as unknown as number,
      }),
    ).rejects.toThrow(UnauthorizedException);
    await expect(
      strategy.validate({ ...payload, tenantId: 8 }),
    ).rejects.toThrow(UnauthorizedException);
    expect(tenantContext.setTenantId).not.toHaveBeenCalled();
  });

  it('blocks a suspended tenant immediately (403 TENANT_SUSPENDED)', async () => {
    usersService.findAuthUser.mockResolvedValue({
      ...activeUser,
      tenant: { ...activeUser.tenant, isActive: false },
    });
    await expect(strategy.validate(payload)).rejects.toMatchObject({
      response: { code: 'TENANT_SUSPENDED' },
    });
    await expect(strategy.validate(payload)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('blocks a deactivated user immediately (403 USER_DEACTIVATED)', async () => {
    usersService.findAuthUser.mockResolvedValue({
      ...activeUser,
      isActive: false,
    });
    await expect(strategy.validate(payload)).rejects.toMatchObject({
      response: { code: 'USER_DEACTIVATED' },
    });
  });
});
