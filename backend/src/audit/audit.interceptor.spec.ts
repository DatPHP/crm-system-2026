import { CallHandler, ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { AuditInterceptor } from './audit.interceptor';
import { AuditService } from './audit.service';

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

  beforeEach(() => {
    auditService = { log: jest.fn().mockResolvedValue(undefined) };
    interceptor = new AuditInterceptor(auditService as unknown as AuditService);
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

  it('passes the handler response through unchanged', async () => {
    await expect(
      run({ method: 'POST', url: '/api/categories', user }),
    ).resolves.toEqual({ id: 10, status: 'PAID' });
  });
});
