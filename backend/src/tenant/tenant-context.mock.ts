import { TenantContext } from './tenant-context.service';

/**
 * Mock TenantContext cho unit test (cùng mẫu với mock NotificationsService):
 *   { provide: TenantContext, useValue: createTenantContextMock() }
 * runAsTenant/runWithoutTenant chạy callback ngay (await như bản thật).
 */
export function createTenantContextMock(tenantId: number | null = 1) {
  const state = { tenantId, bypass: false };
  const mock = {
    getTenantId: jest.fn(() => state.tenantId),
    requireTenantId: jest.fn(() => {
      if (state.tenantId === null) throw new Error('Tenant context missing');
      return state.tenantId;
    }),
    setTenantId: jest.fn((id: number) => {
      state.tenantId = id;
    }),
    isBypassed: jest.fn(() => state.bypass),
    runAsTenant: jest.fn(async (id: number, fn: () => unknown) => {
      const prev = { ...state };
      state.tenantId = id;
      state.bypass = false;
      try {
        return await fn();
      } finally {
        Object.assign(state, prev);
      }
    }),
    runWithoutTenant: jest.fn(async (fn: () => unknown) => {
      const prev = state.bypass;
      state.bypass = true;
      try {
        return await fn();
      } finally {
        state.bypass = prev;
      }
    }),
  };
  return mock as typeof mock & TenantContext;
}
