import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

type Handler = (data?: unknown) => void;
const handlers: Record<string, Handler> = {};
const fakeSocket = {
  on: vi.fn((event: string, cb: Handler) => {
    handlers[event] = cb;
  }),
  off: vi.fn(),
};
const socketState = { socket: fakeSocket as typeof fakeSocket | null, connected: true };

vi.mock("./useSocket", () => ({ useSocket: () => socketState }));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

import { toast } from "sonner";
import { useRealtime } from "./useRealtime";

let queryClient: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

const invalidatedKeys = () =>
  vi
    .mocked(queryClient.invalidateQueries)
    .mock.calls.map(([filters]) => filters?.queryKey);

beforeEach(() => {
  queryClient = new QueryClient();
  vi.spyOn(queryClient, "invalidateQueries").mockResolvedValue();
  socketState.socket = fakeSocket;
  vi.clearAllMocks();
});

describe("useRealtime", () => {
  it("returns the connection state", () => {
    const { result } = renderHook(() => useRealtime(), { wrapper });
    expect(result.current.connected).toBe(true);
  });

  it("does nothing until the socket exists", () => {
    socketState.socket = null;
    renderHook(() => useRealtime(), { wrapper });
    expect(fakeSocket.on).not.toHaveBeenCalled();
  });

  it("order:created refreshes orders, dashboard, notifications and toasts", () => {
    renderHook(() => useRealtime(), { wrapper });

    handlers["order:created"]({
      orderCode: "ORD-1",
      totalPrice: 1500,
      customerName: "John",
    });

    expect(invalidatedKeys()).toEqual([
      ["orders"],
      ["dashboard"],
      ["notifications"],
    ]);
    expect(toast.success).toHaveBeenCalledWith(
      "🛒 New order: ORD-1",
      expect.objectContaining({ description: "$1,500 — John" }),
    );
  });

  it("order:updated also refreshes that order's detail query", () => {
    renderHook(() => useRealtime(), { wrapper });

    handlers["order:updated"]({ id: 7, orderCode: "ORD-7", status: "PAID" });

    expect(invalidatedKeys()).toContainEqual(["order", "7"]);
    expect(invalidatedKeys()).toContainEqual(["notifications"]);
    expect(toast.info).toHaveBeenCalledWith(
      "📦 Order ORD-7: PAID",
      expect.anything(),
    );
  });

  it("dashboard:updated refreshes the dashboard only", () => {
    renderHook(() => useRealtime(), { wrapper });
    handlers["dashboard:updated"]();
    expect(invalidatedKeys()).toEqual([["dashboard"]]);
  });

  it.each([
    ["success", "success"],
    ["warning", "warning"],
    ["info", "info"],
  ] as const)("notification of type %s shows a %s toast", (type, method) => {
    renderHook(() => useRealtime(), { wrapper });
    handlers.notification({ type, message: "hello" });
    expect(toast[method]).toHaveBeenCalledWith("hello");
  });

  it("removes only its own handlers on unmount (socket is shared)", () => {
    const { unmount } = renderHook(() => useRealtime(), { wrapper });
    unmount();

    expect(fakeSocket.off).toHaveBeenCalledTimes(4);
    for (const [event, handler] of fakeSocket.on.mock.calls) {
      expect(fakeSocket.off).toHaveBeenCalledWith(event, handler);
    }
  });
});
