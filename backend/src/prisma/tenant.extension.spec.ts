import {
  applyTenantScope,
  CrossTenantWriteError,
  TENANT_SCOPED_MODELS,
  tenantExtension,
  TenantContextMissingError,
  TenantScopeProvider,
} from './tenant.extension';

type Hook = (p: {
  model: string;
  operation: string;
  args: any;
  query: (a: any) => Promise<any>;
}) => Promise<any>;

// Lấy hook $allOperations thật từ extension
interface CapturedDef {
  query: { $allModels: { $allOperations: Hook } };
}

function getHook(ctx: TenantScopeProvider): Hook {
  const ext = tenantExtension(ctx) as unknown as (client: {
    $extends: (def: CapturedDef) => void;
  }) => void;
  let captured: CapturedDef | undefined;
  ext({ $extends: (def) => (captured = def) });
  return captured!.query.$allModels.$allOperations;
}

const ctx = (tenantId: number | null, bypass = false): TenantScopeProvider => ({
  getTenantId: () => tenantId,
  isBypassed: () => bypass,
});

describe('applyTenantScope()', () => {
  it.each([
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
  ])('%s → forces where.tenantId', (op) => {
    expect(
      applyTenantScope('Order', op, { where: { id: 5 } }, 1).where,
    ).toEqual({ id: 5, tenantId: 1 });
  });

  it('adds a where clause when args are missing (count())', () => {
    expect(applyTenantScope('Order', 'count', undefined, 3)).toEqual({
      where: { tenantId: 3 },
    });
  });

  it('overrides a tenantId supplied by the caller in where', () => {
    expect(
      applyTenantScope('Product', 'findMany', { where: { tenantId: 2 } }, 1)
        .where,
    ).toEqual({ tenantId: 1 });
  });

  it('keeps other args (include/orderBy/select) untouched', () => {
    const args = { where: { id: 1 }, include: { customer: true }, take: 5 };
    expect(applyTenantScope('Order', 'findFirst', args, 1)).toEqual({
      where: { id: 1, tenantId: 1 },
      include: { customer: true },
      take: 5,
    });
  });

  it('create → sets data.tenantId', () => {
    expect(
      applyTenantScope('Customer', 'create', { data: { fullName: 'A' } }, 7),
    ).toEqual({ data: { fullName: 'A', tenantId: 7 } });
  });

  it('create with the same explicit tenantId is allowed', () => {
    expect(
      applyTenantScope('Customer', 'create', { data: { tenantId: 7 } }, 7).data,
    ).toEqual({ tenantId: 7 });
  });

  it('create with another tenantId is blocked', () => {
    expect(() =>
      applyTenantScope('Customer', 'create', { data: { tenantId: 8 } }, 7),
    ).toThrow(CrossTenantWriteError);
  });

  it('create with relation `tenant: { connect }` is blocked', () => {
    expect(() =>
      applyTenantScope(
        'Customer',
        'create',
        { data: { tenant: { connect: { id: 8 } } } },
        7,
      ),
    ).toThrow(CrossTenantWriteError);
  });

  it('createMany → sets tenantId on every row', () => {
    expect(
      applyTenantScope(
        'Notification',
        'createMany',
        { data: [{ title: 'a' }, { title: 'b' }] },
        2,
      ).data,
    ).toEqual([
      { title: 'a', tenantId: 2 },
      { title: 'b', tenantId: 2 },
    ]);
  });

  it('createMany with a single object', () => {
    expect(
      applyTenantScope('Notification', 'createMany', { data: { a: 1 } }, 2)
        .data,
    ).toEqual({ a: 1, tenantId: 2 });
  });

  it('update / updateMany → scope where and refuse moving rows to another tenant', () => {
    expect(
      applyTenantScope(
        'Product',
        'update',
        { where: { id: 1 }, data: { title: 'x' } },
        1,
      ),
    ).toEqual({ where: { id: 1, tenantId: 1 }, data: { title: 'x' } });

    expect(() =>
      applyTenantScope(
        'Product',
        'updateMany',
        { where: {}, data: { tenantId: 2 } },
        1,
      ),
    ).toThrow(CrossTenantWriteError);
  });

  it('upsert → scope where, tenant on create, refuse tenant change on update', () => {
    expect(
      applyTenantScope(
        'Category',
        'upsert',
        { where: { id: 1 }, create: { name: 'c' }, update: { name: 'u' } },
        4,
      ),
    ).toEqual({
      where: { id: 1, tenantId: 4 },
      create: { name: 'c', tenantId: 4 },
      update: { name: 'u' },
    });

    expect(() =>
      applyTenantScope(
        'Category',
        'upsert',
        { where: { id: 1 }, create: {}, update: { tenantId: 9 } },
        4,
      ),
    ).toThrow(CrossTenantWriteError);
  });

  it('unknown operations are refused instead of running unscoped', () => {
    expect(() => applyTenantScope('Order', 'findRaw', {}, 1)).toThrow(
      /does not support/,
    );
  });
});

describe('tenantExtension()', () => {
  const query = jest.fn((a: any) => Promise.resolve(a));

  beforeEach(() => query.mockClear());

  it('scopes tenant models with the current tenant', async () => {
    const hook = getHook(ctx(1));
    await hook({
      model: 'Order',
      operation: 'findMany',
      args: { where: { status: 'PAID' } },
      query,
    });
    expect(query).toHaveBeenCalledWith({
      where: { status: 'PAID', tenantId: 1 },
    });
  });

  it('fails closed when there is no tenant in context', () => {
    const hook = getHook(ctx(null));
    expect(() =>
      hook({ model: 'Customer', operation: 'findMany', args: {}, query }),
    ).toThrow(TenantContextMissingError);
    expect(query).not.toHaveBeenCalled();
  });

  it.each(['Tenant', 'RefreshToken', 'PasswordResetToken', 'TenantSequence'])(
    'does not filter %s',
    async (model) => {
      const hook = getHook(ctx(null));
      const args = { where: { id: 1 } };
      await hook({ model, operation: 'findUnique', args, query });
      expect(query).toHaveBeenCalledWith(args);
    },
  );

  it('controlled bypass runs the query untouched', async () => {
    const hook = getHook(ctx(null, true));
    const args = { where: { email: 'a@b.c' } };
    await hook({ model: 'User', operation: 'findUnique', args, query });
    expect(query).toHaveBeenCalledWith(args);
  });

  it('covers every business table', () => {
    expect([...TENANT_SCOPED_MODELS].sort()).toEqual(
      [
        'AuditLog',
        'Category',
        'Customer',
        'Notification',
        'Order',
        'Product',
        'User',
      ].sort(),
    );
  });
});
