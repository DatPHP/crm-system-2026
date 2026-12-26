import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";

type Listener = () => void;

function makeFakeSocket() {
  const listeners: Record<string, Set<Listener>> = {};
  return {
    connected: false,
    listeners,
    on: vi.fn((event: string, cb: Listener) => {
      (listeners[event] ??= new Set()).add(cb);
    }),
    off: vi.fn((event: string, cb: Listener) => {
      listeners[event]?.delete(cb);
    }),
    connect: vi.fn(),
    disconnect: vi.fn(),
    emit(event: string) {
      listeners[event]?.forEach((cb) => cb());
    },
  };
}

let fakeSocket = makeFakeSocket();
const ioMock = vi.fn(() => fakeSocket);
vi.mock("socket.io-client", () => ({ io: ioMock }));

// Socket là singleton ở module → import lại cho mỗi test
async function loadHook() {
  vi.resetModules();
  return import("./useSocket");
}

beforeEach(() => {
  fakeSocket = makeFakeSocket();
  ioMock.mockClear();
  vi.spyOn(console, "log").mockImplementation(() => undefined);
});

describe("toSocketUrl", () => {
  it.each([
    ["http://localhost:3000/api", "http://localhost:3000"],
    ["https://crm.onrender.com/api/", "https://crm.onrender.com"],
    // Trước đây replace("/api") cắt nhầm "//api" trong host → "https:/.example.com/api"
    ["https://api.example.com/api", "https://api.example.com"],
    ["https://example.com/v1/api", "https://example.com/v1"],
  ])("%s → %s", async (input, expected) => {
    const { toSocketUrl } = await loadHook();
    expect(toSocketUrl(input)).toBe(expected);
  });

  it("falls back to the production backend when unset", async () => {
    const { toSocketUrl } = await loadHook();
    expect(toSocketUrl(undefined)).toBe(
      "https://crm-system-2026-5nqq.onrender.com",
    );
  });
});

describe("useSocket", () => {
  it("creates the socket with reconnection options, without auto-connect", async () => {
    const { useSocket } = await loadHook();
    renderHook(() => useSocket());

    expect(ioMock).toHaveBeenCalledWith(
      "http://localhost:3000",
      expect.objectContaining({
        autoConnect: false,
        transports: ["websocket", "polling"],
        reconnectionDelay: 1000,
        reconnectionAttempts: 5,
        auth: expect.any(Function),
      }),
    );
    expect(fakeSocket.connect).toHaveBeenCalledTimes(1);
  });

  it("sends the CURRENT access token in the handshake (read on every connect)", async () => {
    const { useSocket } = await loadHook();
    renderHook(() => useSocket());
    const calls = ioMock.mock.calls as unknown as [
      string,
      { auth: (cb: (data: object) => void) => void },
    ][];
    const opts = calls[0][1];
    const cb = vi.fn();

    localStorage.setItem("accessToken", "tok-1");
    opts.auth(cb);
    localStorage.setItem("accessToken", "tok-2");
    opts.auth(cb);

    expect(cb).toHaveBeenNthCalledWith(1, { token: "tok-1" });
    expect(cb).toHaveBeenNthCalledWith(2, { token: "tok-2" });
  });

  it("disconnects when the session ends (logout / account locked)", async () => {
    const { useSocket } = await loadHook();
    const session = await import("../lib/session");
    renderHook(() => useSocket());

    session.clearLocalSession();

    expect(fakeSocket.disconnect).toHaveBeenCalled();
  });

  it("tracks connected state from socket events", async () => {
    const { useSocket } = await loadHook();
    const { result } = renderHook(() => useSocket());
    expect(result.current.connected).toBe(false);
    expect(result.current.socket).toBe(fakeSocket);

    act(() => fakeSocket.emit("connect"));
    expect(result.current.connected).toBe(true);

    act(() => fakeSocket.emit("disconnect"));
    expect(result.current.connected).toBe(false);
  });

  it("shares one connection between components", async () => {
    const { useSocket } = await loadHook();
    const a = renderHook(() => useSocket());
    const b = renderHook(() => useSocket());

    expect(ioMock).toHaveBeenCalledTimes(1);
    expect(fakeSocket.connect).toHaveBeenCalledTimes(1);
    expect(a.result.current.socket).toBe(b.result.current.socket);
  });

  it("starts as connected if the shared socket is already connected", async () => {
    const { useSocket } = await loadHook();
    renderHook(() => useSocket());
    fakeSocket.connected = true;

    const { result } = renderHook(() => useSocket());

    expect(result.current.connected).toBe(true);
  });

  it("disconnects only when the last component unmounts", async () => {
    const { useSocket } = await loadHook();
    const a = renderHook(() => useSocket());
    const b = renderHook(() => useSocket());

    a.unmount();
    expect(fakeSocket.disconnect).not.toHaveBeenCalled();
    expect(fakeSocket.listeners.connect.size).toBe(1);

    b.unmount();
    expect(fakeSocket.disconnect).toHaveBeenCalledTimes(1);
    expect(fakeSocket.listeners.connect.size).toBe(0);
  });

  it("reconnects the same socket when used again after a full unmount", async () => {
    const { useSocket } = await loadHook();
    renderHook(() => useSocket()).unmount();
    renderHook(() => useSocket());

    expect(ioMock).toHaveBeenCalledTimes(1);
    expect(fakeSocket.connect).toHaveBeenCalledTimes(2);
  });
});
