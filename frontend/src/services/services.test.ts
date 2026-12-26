import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../lib/axios", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

import api from "../lib/axios";
import { auditService } from "./audit.service";
import { categoryService } from "./category.service";
import { customerService } from "./customer.service";
import { dashboardService } from "./dashboard.service";
import { notificationService } from "./notification.service";
import { orderService } from "./order.service";
import { productService } from "./product.service";
import { userService } from "./user.service";

const mocked = vi.mocked(api);
const blob = { responseType: "blob" };

beforeEach(() => {
  for (const fn of [mocked.get, mocked.post, mocked.patch, mocked.delete]) {
    fn.mockReset();
    fn.mockResolvedValue({ data: "payload" });
  }
});

describe("services unwrap response.data", () => {
  it("returns data, not the axios response", async () => {
    await expect(orderService.getOne(1)).resolves.toBe("payload");
  });
});

describe("list endpoints send search + pagination params", () => {
  it.each([
    ["orderService", orderService, "/orders"],
    ["productService", productService, "/products"],
    ["customerService", customerService, "/customers"],
  ] as const)("%s.getAll()", async (_name, service, url) => {
    await service.getAll();
    expect(mocked.get).toHaveBeenLastCalledWith(url, {
      params: { search: undefined, page: 1, limit: 10 },
    });

    await service.getAll("abc", 3, 25);
    expect(mocked.get).toHaveBeenLastCalledWith(url, {
      params: { search: "abc", page: 3, limit: 25 },
    });
  });
});

describe("CRUD endpoints", () => {
  it.each([
    ["categories", categoryService],
    ["customers", customerService],
    ["products", productService],
  ] as const)("/%s", async (resource, service) => {
    await service.getOne(2);
    expect(mocked.get).toHaveBeenLastCalledWith(`/${resource}/2`);

    await service.create({ a: 1 });
    expect(mocked.post).toHaveBeenLastCalledWith(`/${resource}`, { a: 1 });

    await service.update(2, { a: 2 });
    expect(mocked.patch).toHaveBeenLastCalledWith(`/${resource}/2`, { a: 2 });

    await service.remove(2);
    expect(mocked.delete).toHaveBeenLastCalledWith(`/${resource}/2`);
  });

  it("categoryService.getAll()", async () => {
    await categoryService.getAll();
    expect(mocked.get).toHaveBeenCalledWith("/categories");
  });

  it("orderService create/update/cancel", async () => {
    await orderService.create({ customerId: 1 });
    expect(mocked.post).toHaveBeenCalledWith("/orders", { customerId: 1 });

    await orderService.update(3, { status: "PAID" });
    expect(mocked.patch).toHaveBeenCalledWith("/orders/3", { status: "PAID" });

    await orderService.cancel(3);
    expect(mocked.patch).toHaveBeenLastCalledWith("/orders/3/cancel");
  });
});

describe("export endpoints request blobs", () => {
  it.each([
    [() => orderService.exportExcel(), "/export/orders/excel"],
    [() => orderService.exportPdf(), "/export/orders/pdf"],
    [() => orderService.getInvoice(9), "/export/orders/9/invoice"],
    [() => productService.exportExcel(), "/export/products/excel"],
    [() => customerService.exportExcel(), "/export/customers/excel"],
  ])("%#: %s", async (call, url) => {
    await call();
    expect(mocked.get).toHaveBeenLastCalledWith(url, blob);
  });
});

describe("notificationService", () => {
  it("hits the notification endpoints", async () => {
    await notificationService.getAll();
    await notificationService.markAsRead(4);
    await notificationService.markAllAsRead();
    await notificationService.remove(4);
    await notificationService.clearRead();

    expect(mocked.get).toHaveBeenCalledWith("/notifications");
    expect(mocked.patch).toHaveBeenCalledWith("/notifications/4/read");
    expect(mocked.patch).toHaveBeenCalledWith("/notifications/read-all");
    expect(mocked.delete).toHaveBeenCalledWith("/notifications/4");
    expect(mocked.delete).toHaveBeenCalledWith("/notifications/clear/read");
  });
});

describe("auditService / dashboardService", () => {
  it("passes audit filters as query params", async () => {
    await auditService.getAll({ entity: "Order", page: 2 });
    expect(mocked.get).toHaveBeenCalledWith("/audit-logs", {
      params: { entity: "Order", page: 2 },
    });

    await auditService.getStats();
    expect(mocked.get).toHaveBeenLastCalledWith("/audit-logs/stats");
  });

  it("dashboardService.getSummary()", async () => {
    await dashboardService.getSummary();
    expect(mocked.get).toHaveBeenCalledWith("/dashboard/summary");
  });
});

describe("userService", () => {
  it("profile and password endpoints", async () => {
    await userService.getProfile();
    await userService.updateProfile({ name: "New" });
    await userService.changePassword({
      currentPassword: "a",
      newPassword: "b",
    });

    expect(mocked.get).toHaveBeenCalledWith("/users/profile");
    expect(mocked.patch).toHaveBeenCalledWith("/users/profile", { name: "New" });
    expect(mocked.patch).toHaveBeenCalledWith("/users/password", {
      currentPassword: "a",
      newPassword: "b",
    });
  });

  it("updateAvatar() uploads the file as multipart form data", async () => {
    const file = new File(["img"], "a.png", { type: "image/png" });

    await userService.updateAvatar(file);

    const [url, body, config] = mocked.patch.mock.calls[0];
    expect(url).toBe("/users/avatar");
    expect((body as FormData).get("file")).toBe(file);
    expect(config).toEqual({
      headers: { "Content-Type": "multipart/form-data" },
    });
  });
});
