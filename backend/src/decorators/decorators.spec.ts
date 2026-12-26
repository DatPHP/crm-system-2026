import { ExecutionContext } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { CurrentUser } from './current-user.decorator';
import { Roles, ROLES_KEY } from './roles.decorator';
import { PrismaService } from '../prisma/prisma.service';

// Lấy factory thật của một param decorator
function getParamFactory(decorator: () => ParameterDecorator) {
  class TestController {
    handler(@decorator() _value: unknown) {
      return _value;
    }
  }
  const args = Reflect.getMetadata(
    ROUTE_ARGS_METADATA,
    TestController,
    'handler',
  ) as Record<
    string,
    { factory: (data: unknown, ctx: ExecutionContext) => unknown }
  >;
  return Object.values(args)[0].factory;
}

describe('@CurrentUser()', () => {
  it('returns request.user', () => {
    const factory = getParamFactory(CurrentUser);
    const user = { id: 1, role: 'ADMIN' };
    const ctx = {
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    } as unknown as ExecutionContext;

    expect(factory(undefined, ctx)).toBe(user);
  });
});

describe('@Roles()', () => {
  it('stores the roles under ROLES_KEY', () => {
    class C {
      @Roles('ADMIN', 'SUPER_ADMIN')
      m() {}
    }
    expect(Reflect.getMetadata(ROLES_KEY, C.prototype.m)).toEqual([
      'ADMIN',
      'SUPER_ADMIN',
    ]);
  });
});

describe('PrismaService', () => {
  it('connects on module init', async () => {
    const service = new PrismaService();
    const connect = jest
      .spyOn(service, '$connect')
      .mockResolvedValue(undefined);

    await service.onModuleInit();

    expect(connect).toHaveBeenCalled();
  });
});
