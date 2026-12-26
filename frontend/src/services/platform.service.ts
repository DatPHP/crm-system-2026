import api from "../lib/axios";

export interface PlatformTenant {
  id: number;
  name: string;
  slug: string;
  plan: string;
  isActive: boolean;
  createdAt: string;
  counts: { users: number; customers: number; products: number; orders: number };
}

export const platformService = {
  listTenants: (): Promise<PlatformTenant[]> =>
    api.get("/platform/tenants").then((r) => r.data),

  setTenantStatus: (id: number, isActive: boolean): Promise<PlatformTenant> =>
    api.patch(`/platform/tenants/${id}/status`, { isActive }).then((r) => r.data),
};
