import { CallHandler, ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { AuditInterceptor } from './audit.interceptor';
import { AuditService } from './audit.service';
import { createTenantContextMock } from '../tenant/tenant-context.mock';
import { redactSensitive } from './audit.interceptor';

const user = { id: 1, name: 'Admin', role: 'ADMIN' };

function makeContext(req: Record<string, unknown>): ExecutionContext {
  const request = { headers: {}, ip: '127.0.0.1', body: {}, ...req };
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

const flush = () => new Promise((r) => setImmediate(r));

describe('AuditInterceptor', () => {
  let interceptor: AuditInterceptor;
  let auditService: { log: jest.Mock };
  let next: CallHandler;
  let ctx: ReturnType<typeof createTenantContextMock>;

  beforeEach(() => {
    auditService = { log: jest.fn().mockResolvedValue(undefined) };
    ctx = createTenantContextMock(4);
    interceptor = new AuditInterceptor(
      auditService as unknown as AuditService,
      ctx,
    );
    next = { handle: jest.fn(() => of({ id: 10, status: 'PAID' })) };
  });

  async function run(req: Record<string, unknown>) {
    const result = await lastValueFrom(
      interceptor.intercept(makeContext(req), next),
    );
    await flush();
    return result;
  }

  it('does not log GET requests', async () => {
    await run({ method: 'GET', url: '/api/orders', user });
    expect(auditService.log).not.toHaveBeenCalled();
  });

  it.each(['/api/auth/login', '/api/upload/products/1', '/api/export/x'])(
    'skips %s',
    async (url) => {
      await run({ method: 'POST', url, user });
      expect(auditService.log).not.toHaveBeenCalled();
    },
  );

  it('skips unauthenticated requests', async () => {
    await run({ method: 'POST', url: '/api/orders' });
    expect(auditService.log).not.toHaveBeenCalled();
  });

  it('logs CREATE with response as "after" and no "before"', async () => {
    await run({
      method: 'POST',
      url: '/api/orders',
      user,
      body: { customerId: 1 },
      headers: { 'user-agent': 'jest' },
    });

    expect(auditService.log).toHaveBeenCalledWith({
      userId: 1,
      userName: 'Admin',
      userRole: 'ADMIN',
      action: 'CREATE',
      entity: 'Order',
      entityId: undefined,
      before: undefined,
      after: { id: 10, status: 'PAID' },
      ipAddress: '127.0.0.1',
      userAgent: 'jest',
    });
  });

  it.each([
    ['PATCH', 'UPDATE'],
    ['PUT', 'UPDATE'],
  ])('maps %s to %s and extracts entity id', async (method, action) => {
    await run({
      method,
      url: '/api/products/42',
      user,
      body: { price: 9 },
    });

    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action,
        entity: 'Product',
        entityId: 42,
        before: { price: 9 },
      }),
    );
  });

  it('logs DELETE without "after"', async () => {
    await run({ method: 'DELETE', url: '/api/customers/3', user });
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'DELETE',
        entity: 'Customer',
        entityId: 3,
        after: undefined,
      }),
    );
  });

  it('falls back to x-forwarded-for and "Unknown" entity', async () => {
    await run({
      method: 'POST',
      url: '/api/something',
      user,
      ip: undefined,
      headers: { 'x-forwarded-for': '10.0.0.1' },
    });
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        entity: 'Unknown',
        ipAddress: '10.0.0.1',
        userAgent: '',
      }),
    );
  });

  it('writes the log inside the tenant of the request', async () => {
    await run({ method: 'POST', url: '/api/orders', user });
    expect(ctx.runAsTenant).toHaveBeenCalledWith(4, expect.any(Function));
    expect(auditService.log).toHaveBeenCalledTimes(1);
  });

  it('does not log when no tenant is resolved', async () => {
    ctx.getTenantId.mockReturnValue(null);
    await run({ method: 'POST', url: '/api/orders', user });
    expect(auditService.log).not.toHaveBeenCalled();
  });

  it('never stores passwords or tokens (PATCH /users/password)', async () => {
    await run({
      method: 'PATCH',
      url: '/api/users/password',
      user,
      body: { currentPassword: 'old-secret', newPassword: 'new-secret' },
    });
    const [[entry]] = auditService.log.mock.calls as [[{ before: unknown }]];
    expect(entry.before).toEqual({
      currentPassword: '[REDACTED]',
      newPassword: '[REDACTED]',
    });
    expect(JSON.stringify(entry)).not.toContain('secret');
  });

  it('maps team / tenant routes to their entities', async () => {
    await run({ method: 'PATCH', url: '/api/users/7/status', user });
    await run({ method: 'PATCH', url: '/api/platform/tenants/3/status', user });
    expect(auditService.log).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ entity: 'User', entityId: 7 }),
    );
    expect(auditService.log).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ entity: 'Tenant', entityId: 3 }),
    );
  });

  it('redactSensitive() handles nesting, arrays and dates', () => {
    const date = new Date(0);
    expect(
      redactSensitive({
        a: { refreshToken: 'x', ok: 1 },
        list: [{ apiKey: 'k' }],
        at: date,
      }),
    ).toEqual({
      a: { refreshToken: '[REDACTED]', ok: 1 },
      list: [{ apiKey: '[REDACTED]' }],
      at: date,
    });
  });

  it('passes the handler response through unchanged', async () => {
    await expect(
      run({ method: 'POST', url: '/api/categories', user }),
    ).resolves.toEqual({ id: 10, status: 'PAID' });
  });
});
