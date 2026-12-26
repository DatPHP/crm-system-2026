import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import { ROLES_KEY } from '../decorators/roles.decorator';

function makeContext(user?: { role: string }): ExecutionContext {
  return {
    getHandler: () => 'handler',
    getClass: () => 'class',
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  let reflector: { getAllAndOverride: jest.Mock };
  let guard: RolesGuard;

  beforeEach(() => {
    reflector = { getAllAndOverride: jest.fn() };
    guard = new RolesGuard(reflector as unknown as Reflector);
  });

  it('allows any authenticated user when no @Roles is set', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    expect(guard.canActivate(makeContext({ role: 'STAFF' }))).toBe(true);
  });

  it('reads metadata from handler then class', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    guard.canActivate(makeContext({ role: 'STAFF' }));
    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(ROLES_KEY, [
      'handler',
      'class',
    ]);
  });

  it('allows a user whose role is listed', () => {
    reflector.getAllAndOverride.mockReturnValue(['ADMIN', 'SUPER_ADMIN']);
    expect(guard.canActivate(makeContext({ role: 'ADMIN' }))).toBe(true);
  });

  it('rejects a user whose role is not listed', () => {
    reflector.getAllAndOverride.mockReturnValue(['ADMIN', 'SUPER_ADMIN']);
    expect(() => guard.canActivate(makeContext({ role: 'STAFF' }))).toThrow(
      new ForbiddenException(
        'Required role: ADMIN or SUPER_ADMIN. Your role: STAFF',
      ),
    );
  });

  it('rejects when there is no user on the request', () => {
    reflector.getAllAndOverride.mockReturnValue(['ADMIN']);
    expect(() => guard.canActivate(makeContext())).toThrow(ForbiddenException);
  });
});
