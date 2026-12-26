import { Prisma } from '@prisma/client';

/**
 * Prisma Client Extension cô lập dữ liệu theo tenant (row-level).
 *
 * Dùng `$extends` (không dùng middleware `$use` — đã bị gỡ ở Prisma mới).
 * Với mọi model thuộc TENANT_SCOPED_MODELS:
 *   - đọc / đếm / tổng hợp / sửa / xoá → ép `where.tenantId = <tenant hiện tại>`
 *   - tạo mới                            → ép `data.tenantId = <tenant hiện tại>`
 *   - không có tenant trong context      → NÉM LỖI (fail-closed), không chạy query
 *
 * Interactive `$transaction(async (tx) => ...)` của client đã mở rộng cũng đi
 * qua extension, nên filter không bị lọt trong transaction.
 *
 * Giới hạn cần biết (đã xử lý ở tầng service):
 *   - Nested write (vd. `connect`/`create` lồng) và raw SQL không qua extension.
 *   - Khoá ngoại do client gửi lên (categoryId, customerId, productId, parentId)
 *     phải được kiểm tra thuộc tenant hiện tại trước khi ghi.
 */

/** Model có cột tenantId và luôn bị lọc. Tenant, RefreshToken,
 *  PasswordResetToken, TenantSequence, OrderItem, OrderHistory thì không. */
export const TENANT_SCOPED_MODELS: ReadonlySet<string> = new Set([
  'User',
  'Customer',
  'Category',
  'Product',
  'Order',
  'Notification',
  'AuditLog',
]);

export interface TenantScopeProvider {
  getTenantId(): number | null;
  isBypassed(): boolean;
}

export class TenantContextMissingError extends Error {
  constructor(model?: string, operation?: string) {
    super(
      model
        ? `Tenant context missing for ${model}.${operation} — refusing to run an unscoped query`
        : 'Tenant context missing',
    );
    this.name = 'TenantContextMissingError';
  }
}

export class CrossTenantWriteError extends Error {
  constructor(model: string, operation: string) {
    super(`Cross-tenant write blocked on ${model}.${operation}`);
    this.name = 'CrossTenantWriteError';
  }
}

type AnyArgs = Record<string, any> | undefined;

const WHERE_OPERATIONS = new Set([
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
  'delete',
  'deleteMany',
]);

const UPDATE_OPERATIONS = new Set([
  'update',
  'updateMany',
  'updateManyAndReturn',
]);

const CREATE_MANY_OPERATIONS = new Set(['createMany', 'createManyAndReturn']);

function scopeWhere(args: AnyArgs, tenantId: number): Record<string, any> {
  // findUnique cũng nhận thêm field không-unique (extendedWhereUnique, GA từ Prisma 5)
  const where = (args?.where ?? {}) as Record<string, unknown>;
  return { ...(args ?? {}), where: { ...where, tenantId } };
}

function withTenant(
  data: Record<string, any>,
  tenantId: number,
  model: string,
  operation: string,
): Record<string, any> {
  if (data.tenantId !== undefined && data.tenantId !== tenantId) {
    throw new CrossTenantWriteError(model, operation);
  }
  if (data.tenant !== undefined) {
    // Dạng relation `tenant: { connect }` không trộn được với tenantId scalar
    throw new CrossTenantWriteError(model, operation);
  }
  return { ...data, tenantId };
}

function assertNoTenantChange(
  data: Record<string, any> | undefined,
  tenantId: number,
  model: string,
  operation: string,
): void {
  if (!data) return;
  if (
    (data.tenantId !== undefined && data.tenantId !== tenantId) ||
    data.tenant !== undefined
  ) {
    throw new CrossTenantWriteError(model, operation);
  }
}

/** Thuần (pure) để unit test: trả về args mới đã gắn tenant. */
export function applyTenantScope(
  model: string,
  operation: string,
  args: AnyArgs,
  tenantId: number,
): Record<string, any> {
  if (WHERE_OPERATIONS.has(operation)) {
    return scopeWhere(args, tenantId);
  }

  if (UPDATE_OPERATIONS.has(operation)) {
    assertNoTenantChange(args?.data, tenantId, model, operation);
    return scopeWhere(args, tenantId);
  }

  if (operation === 'create') {
    return {
      ...args,
      data: withTenant(args?.data ?? {}, tenantId, model, operation),
    };
  }

  if (CREATE_MANY_OPERATIONS.has(operation)) {
    const data: unknown = args?.data;
    return {
      ...args,
      data: Array.isArray(data)
        ? data.map((d: Record<string, any>) =>
            withTenant(d, tenantId, model, operation),
          )
        : withTenant(
            (data ?? {}) as Record<string, any>,
            tenantId,
            model,
            operation,
          ),
    };
  }

  if (operation === 'upsert') {
    assertNoTenantChange(args?.update, tenantId, model, operation);
    return {
      ...scopeWhere(args, tenantId),
      create: withTenant(args?.create ?? {}, tenantId, model, operation),
    };
  }

  // Operation lạ (raw Mongo, API mới...) → từ chối thay vì chạy không lọc
  throw new Error(
    `Tenant extension does not support ${model}.${operation} — add explicit handling`,
  );
}

export function tenantExtension(ctx: TenantScopeProvider) {
  return Prisma.defineExtension({
    name: 'tenant-isolation',
    query: {
      $allModels: {
        $allOperations({ model, operation, args, query }) {
          if (!TENANT_SCOPED_MODELS.has(model) || ctx.isBypassed()) {
            return query(args);
          }
          const tenantId = ctx.getTenantId();
          if (tenantId === null) {
            throw new TenantContextMissingError(model, operation);
          }
          return query(
            applyTenantScope(model, operation, args as AnyArgs, tenantId),
          );
        },
      },
    },
  });
}
