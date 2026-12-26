import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtStrategy } from './jwt.strategy';
import { UsersService } from '../users/users.service';
import { createTenantContextMock } from '../tenant/tenant-context.mock';

describe('JwtStrategy', () => {
  const usersService = { findById: jest.fn() };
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

  it('returns the user for a valid payload', async () => {
    const user = { id: 1, email: 'a@b.c', role: 'ADMIN', tenantId: 7 };
    usersService.findById.mockResolvedValue(user);

    await expect(
      strategy.validate({ sub: 1, email: 'a@b.c', role: 'ADMIN' }),
    ).resolves.toEqual(user);
    expect(usersService.findById).toHaveBeenCalledWith(1);
    // tra user bằng bypass, rồi gán tenant lấy từ DB vào context
    expect(tenantContext.runWithoutTenant).toHaveBeenCalled();
    expect(tenantContext.setTenantId).toHaveBeenCalledWith(7);
  });

  it('throws UnauthorizedException when the user no longer exists', async () => {
    usersService.findById.mockResolvedValue(null);
    await expect(
      strategy.validate({ sub: 99, email: 'x@y.z', role: 'STAFF' }),
    ).rejects.toThrow(UnauthorizedException);
  });
});
