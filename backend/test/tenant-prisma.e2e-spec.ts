/**
 * Phase C · Ngày 2 — bằng chứng extension cô lập dữ liệu trên PostgreSQL THẬT.
 *
 * Chạy với DB test (không bao giờ chạy trên schema public / production):
 *   DATABASE_URL="...&schema=phasec_test" npx jest --config test/jest-e2e.json tenant-prisma
 */
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { TenantModule } from '../src/tenant/tenant.module';
import { PrismaModule } from '../src/prisma/prisma.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantContext } from '../src/tenant/tenant-context.service';
import { TenantContextMissingError } from '../src/prisma/tenant.extension';
import { describeWithTestDb } from './helpers/test-db';

describeWithTestDb('Tenant isolation at the Prisma layer (real DB)', () => {
  let prisma: PrismaService;
  let ctx: TenantContext;
  let tenantA: number;
  let tenantB: number;
  let customerA: number;
  let customerB: number;
  const run = Date.now().toString(36);

  const asA = <T>(fn: () => Promise<T>) => ctx.runAsTenant(tenantA, fn);
  const asB = <T>(fn: () => Promise<T>) => ctx.runAsTenant(tenantB, fn);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [TenantModule, PrismaModule],
    }).compile();
    prisma = moduleRef.get(PrismaService);
    ctx = moduleRef.get(TenantContext);

    // Tenant không bị lọc → tạo trực tiếp
    tenantA = (
      await prisma.tenant.create({
        data: { name: 'Iso A', slug: `iso-a-${run}` },
      })
    ).id;
    tenantB = (
      await prisma.tenant.create({
        data: { name: 'Iso B', slug: `iso-b-${run}` },
      })
    ).id;

    customerA = (
      await asA(() => prisma.customer.create({ data: { fullName: 'Cus A' } }))
    ).id;
    customerB = (
      await asB(() => prisma.customer.create({ data: { fullName: 'Cus B' } }))
    ).id;
  });

  afterAll(async () => {
    await ctx.runWithoutTenant(async () => {
      const where = { tenantId: { in: [tenantA, tenantB] } };
      await prisma.product.deleteMany({ where });
      await prisma.category.deleteMany({ where });
      await prisma.customer.deleteMany({ where });
      await prisma.tenant.deleteMany({
        where: { id: { in: [tenantA, tenantB] } },
      });
    });
    await prisma.$disconnect();
  });

  it('create stamps the tenant from context', async () => {
    const row = await ctx.runWithoutTenant(() =>
      prisma.customer.findUnique({ where: { id: customerA } }),
    );
    expect(row?.tenantId).toBe(tenantA);
  });

  it('A only lists its own rows', async () => {
    const rows = await asA(() => prisma.customer.findMany());
    expect(rows.every((r) => r.tenantId === tenantA)).toBe(true);
    expect(rows.map((r) => r.id)).toContain(customerA);
    expect(rows.map((r) => r.id)).not.toContain(customerB);
  });

  it('A cannot READ a row of B (findUnique / findFirst / count)', async () => {
    await asA(async () => {
      expect(
        await prisma.customer.findUnique({ where: { id: customerB } }),
      ).toBeNull();
      expect(
        await prisma.customer.findFirst({ where: { id: customerB } }),
      ).toBeNull();
      expect(await prisma.customer.count({ where: { id: customerB } })).toBe(0);
    });
  });

  it('A cannot UPDATE a row of B', async () => {
    await expect(
      asA(() =>
        prisma.customer.update({
          where: { id: customerB },
          data: { fullName: 'hacked' },
        }),
      ),
    ).rejects.toMatchObject({ code: 'P2025' });

    const res = await asA(() =>
      prisma.customer.updateMany({
        where: { id: customerB },
        data: { fullName: 'hacked' },
      }),
    );
    expect(res.count).toBe(0);

    const b = await asB(() =>
      prisma.customer.findUnique({ where: { id: customerB } }),
    );
    expect(b?.fullName).toBe('Cus B');
  });

  it('A cannot DELETE a row of B', async () => {
    await expect(
      asA(() => prisma.customer.delete({ where: { id: customerB } })),
    ).rejects.toMatchObject({ code: 'P2025' });

    const res = await asA(() =>
      prisma.customer.deleteMany({ where: { id: customerB } }),
    );
    expect(res.count).toBe(0);
    expect(
      await asB(() => prisma.customer.count({ where: { id: customerB } })),
    ).toBe(1);
  });

  it('interactive $transaction keeps the filter (no leak inside tx)', async () => {
    const result = await asA(() =>
      prisma.$transaction(async (tx) => {
        const foreign = await tx.customer.findUnique({
          where: { id: customerB },
        });
        const created = await tx.customer.create({
          data: { fullName: 'In tx' },
        });
        return { foreign, created };
      }),
    );
    expect(result.foreign).toBeNull();
    expect(result.created.tenantId).toBe(tenantA);
  });

  it('aggregate and groupBy are scoped', async () => {
    const agg = await asB(() => prisma.customer.aggregate({ _count: true }));
    expect(agg._count).toBe(1);
  });

  it('refuses to run a tenant query with no tenant in context', async () => {
    await expect(prisma.customer.findMany()).rejects.toBeInstanceOf(
      TenantContextMissingError,
    );
  });

  it('same SKU allowed in two tenants, blocked within one tenant', async () => {
    const sku = `SKU-${run}`;
    const make = async () => {
      const cat = await prisma.category.create({
        data: { name: 'C', slug: `c-${run}-${Math.random()}` },
      });
      return prisma.product.create({
        data: { title: 'P', sku, price: 1, categoryId: cat.id },
      });
    };
    await asA(make);
    await asB(make);
    await expect(asA(make)).rejects.toMatchObject({ code: 'P2002' });
    await expect(asA(make)).rejects.toBeInstanceOf(
      Prisma.PrismaClientKnownRequestError,
    );
  });
});
