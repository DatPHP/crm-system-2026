import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { PlatformAdminGuard } from './platform-admin.guard';

const ctxWith = (user?: object) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  }) as unknown as ExecutionContext;

describe('PlatformAdminGuard', () => {
  const guard = new PlatformAdminGuard();

  it('allows platform admins', () => {
    expect(guard.canActivate(ctxWith({ isPlatformAdmin: true }))).toBe(true);
  });

  it.each([
    ['a company SUPER_ADMIN', { role: 'SUPER_ADMIN', isPlatformAdmin: false }],
    ['a user without the flag', { role: 'ADMIN' }],
    ['no user', undefined],
  ])('rejects %s', (_label, user) => {
    expect(() => guard.canActivate(ctxWith(user))).toThrow(ForbiddenException);
  });
});
