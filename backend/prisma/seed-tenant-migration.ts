/**
 * Phase C — Bước 2 (backfill) chạy tay / kiểm tra lại.
 *
 * Migration `20261226100100_backfill_default_tenant` đã làm việc này bằng SQL
 * trong `prisma migrate deploy`. Script này tương đương, idempotent, dùng để:
 *   - kiểm tra sau migration không còn dòng tenantId NULL (--check)
 *   - backfill lại nếu có dữ liệu được ghi bởi code cũ giữa bước 1 và bước 3
 *
 * Chạy:  npx ts-node prisma/seed-tenant-migration.ts          (backfill)
 *        npx ts-node prisma/seed-tenant-migration.ts --check  (chỉ đếm NULL)
 *
 * Dùng PrismaClient THUẦN (không có tenant extension) vì đây là script nền tảng.
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Neon pooler (PgBouncer) bỏ qua search_path của tham số ?schema= với raw SQL,
// nên luôn gắn tên schema tường minh.
const SCHEMA =
  new URL(process.env.DATABASE_URL ?? 'postgresql://x/x').searchParams.get(
    'schema',
  ) ?? 'public';
const q = (table: string) => `"${SCHEMA}"."${table}"`;

const TABLES = [
  'users',
  'customers',
  'categories',
  'products',
  'orders',
  'notifications',
  'audit_logs',
] as const;

async function countNulls(): Promise<Record<string, number>> {
  const result: Record<string, number> = {};
  for (const table of TABLES) {
    const rows = await prisma.$queryRawUnsafe<{ n: number }[]>(
      `SELECT COUNT(*)::int AS n FROM ${q(table)} WHERE "tenantId" IS NULL`,
    );
    result[table] = rows[0].n;
  }
  return result;
}

async function main() {
  if (process.argv.includes('--check')) {
    const nulls = await countNulls();
    console.table(nulls);
    const total = Object.values(nulls).reduce((a, b) => a + b, 0);
    if (total > 0) {
      console.error(`❌ ${total} row(s) still have NULL tenantId`);
      process.exitCode = 1;
    } else {
      console.log('✅ No NULL tenantId left');
    }
    return;
  }

  const defaultTenant = await prisma.tenant.upsert({
    where: { slug: 'default-company' },
    update: {},
    create: {
      name: 'Default Company',
      slug: 'default-company',
      plan: 'ENTERPRISE',
    },
  });
  console.log(`Default tenant #${defaultTenant.id}`);

  // Sau bước 3 cột đã NOT NULL nên updateMany theo { tenantId: null } không
  // còn hợp lệ về kiểu; dùng SQL để script chạy được ở mọi thời điểm.
  for (const table of TABLES) {
    const updated = await prisma.$executeRawUnsafe(
      `UPDATE ${q(table)} SET "tenantId" = $1 WHERE "tenantId" IS NULL`,
      defaultTenant.id,
    );
    console.log(`${table}: ${updated} row(s) backfilled`);
  }

  const orderCount = await prisma.order.count({
    where: { tenantId: defaultTenant.id },
  });
  await prisma.tenantSequence.upsert({
    where: { tenantId_name: { tenantId: defaultTenant.id, name: 'order' } },
    update: {},
    create: { tenantId: defaultTenant.id, name: 'order', value: orderCount },
  });

  console.table(await countNulls());
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
