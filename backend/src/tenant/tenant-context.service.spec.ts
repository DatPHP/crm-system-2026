import { Test } from '@nestjs/testing';
import { ClsModule, ClsService } from 'nestjs-cls';
import { TenantContext } from './tenant-context.service';
import { TenantContextMissingError } from '../prisma/tenant.extension';

describe('TenantContext', () => {
  let ctx: TenantContext;
  let cls: ClsService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ClsModule.forRoot({ global: true })],
      providers: [TenantContext],
    }).compile();
    ctx = moduleRef.get(TenantContext);
    cls = moduleRef.get(ClsService);
  });

  it('returns null outside of any context', () => {
    expect(ctx.getTenantId()).toBeNull();
    expect(ctx.isBypassed()).toBe(false);
    expect(() => ctx.requireTenantId()).toThrow(TenantContextMissingError);
  });

  it('stores the tenant for the current request context', () => {
    cls.run(() => {
      expect(ctx.getTenantId()).toBeNull();
      ctx.setTenantId(42);
      expect(ctx.getTenantId()).toBe(42);
      expect(ctx.requireTenantId()).toBe(42);
    });
  });

  it('keeps concurrent contexts isolated (AsyncLocalStorage)', async () => {
    const read = (id: number, delay: number) =>
      cls.run(async () => {
        ctx.setTenantId(id);
        await new Promise((r) => setTimeout(r, delay));
        return ctx.getTenantId();
      });
    await expect(Promise.all([read(1, 20), read(2, 5)])).resolves.toEqual([
      1, 2,
    ]);
  });

  it('runAsTenant() overrides only inside the callback', async () => {
    await cls.run(async () => {
      ctx.setTenantId(1);
      const inner = await ctx.runAsTenant(2, () => ctx.getTenantId());
      expect(inner).toBe(2);
      expect(ctx.getTenantId()).toBe(1);
    });
  });

  // Hồi quy: PrismaPromise chỉ chạy query khi .then() được gọi. Helper phải
  // await bên trong context, nếu không query chạy với tenant/bypass sai.
  it('executes lazy thenables (PrismaPromise) inside the child context', async () => {
    const lazy = () => ({
      then: (resolve: (v: unknown) => void) =>
        resolve({ tenant: ctx.getTenantId(), bypass: ctx.isBypassed() }),
    });
    await cls.run(async () => {
      ctx.setTenantId(1);
      await expect(ctx.runAsTenant(2, lazy as any)).resolves.toEqual({
        tenant: 2,
        bypass: false,
      });
      await expect(ctx.runWithoutTenant(lazy as any)).resolves.toEqual({
        tenant: 1,
        bypass: true,
      });
    });
  });

  it('runAsTenant() works without an outer context and survives awaits', async () => {
    await expect(
      ctx.runAsTenant(9, async () => {
        await Promise.resolve();
        return ctx.requireTenantId();
      }),
    ).resolves.toBe(9);
  });

  it('runWithoutTenant() is a scoped, explicit bypass', async () => {
    await cls.run(async () => {
      ctx.setTenantId(1);
      await expect(ctx.runWithoutTenant(() => ctx.isBypassed())).resolves.toBe(
        true,
      );
      expect(ctx.isBypassed()).toBe(false);
    });
  });

  it('runAsTenant() inside a bypass re-enables filtering', async () => {
    await ctx.runWithoutTenant(async () => {
      await expect(ctx.runAsTenant(3, () => ctx.isBypassed())).resolves.toBe(
        false,
      );
    });
  });
});
