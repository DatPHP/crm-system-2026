import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import axios, {
  AxiosError,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";
import api from "./axios";
import { browser } from "./session";

type Handler = (config: InternalAxiosRequestConfig) => Promise<AxiosResponse>;

const ok = (config: InternalAxiosRequestConfig, data: unknown = {}) =>
  Promise.resolve({ data, status: 200, statusText: "OK", headers: {}, config });

const fail = (
  config: InternalAxiosRequestConfig,
  status: number,
  data: unknown = {},
) =>
  Promise.reject(
    new AxiosError("fail", "ERR_BAD_REQUEST", config, null, {
      data,
      status,
      statusText: "",
      headers: {},
      config,
    }),
  );

let handler: Handler;
const adapter = vi.fn<AxiosAdapter>((config) => handler(config));
const originalAdapter = api.defaults.adapter;

let redirect: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  api.defaults.adapter = adapter;
  adapter.mockClear();
  redirect = vi.spyOn(browser, "redirect").mockImplementation(() => {});
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

const authHeaderOf = (call: number) =>
  adapter.mock.calls[call][0].headers.Authorization as string | undefined;

describe("api axios instance", () => {
  it("uses VITE_API_URL as baseURL", () => {
    expect(api.defaults.baseURL).toBe("http://localhost:3000/api");
  });

  it("attaches the access token from localStorage", async () => {
    localStorage.setItem("accessToken", "acc-1");
    handler = (c) => ok(c);

    await api.get("/orders");

    expect(authHeaderOf(0)).toBe("Bearer acc-1");
  });

  it("falls back to the legacy 'token' key", async () => {
    localStorage.setItem("token", "legacy");
    handler = (c) => ok(c);

    await api.get("/orders");

    expect(authHeaderOf(0)).toBe("Bearer legacy");
  });

  it("sends no Authorization header without a token", async () => {
    handler = (c) => ok(c);
    await api.get("/orders");
    expect(authHeaderOf(0)).toBeUndefined();
  });

  it("passes non-401 errors through untouched", async () => {
    const post = vi.spyOn(axios, "post");
    handler = (c) => fail(c, 500);

    await expect(api.get("/orders")).rejects.toMatchObject({
      response: { status: 500 },
    });
    expect(post).not.toHaveBeenCalled();
  });

  describe("account / company locked (403 + code)", () => {
    it.each(["TENANT_SUSPENDED", "USER_DEACTIVATED"])(
      "%s → wipes the session and goes to /login with the reason",
      async (code) => {
        localStorage.setItem("accessToken", "acc");
        localStorage.setItem("refreshToken", "ref");
        localStorage.setItem("auth-storage", "{}");
        handler = (c) => fail(c, 403, { code });

        await expect(api.get("/orders")).rejects.toBeInstanceOf(AxiosError);

        expect(localStorage.getItem("accessToken")).toBeNull();
        expect(localStorage.getItem("refreshToken")).toBeNull();
        expect(localStorage.getItem("auth-storage")).toBeNull();
        expect(redirect).toHaveBeenCalledWith(`/login?reason=${code}`);
      },
    );

    it("a plain 403 (missing role) does NOT log the user out", async () => {
      localStorage.setItem("accessToken", "acc");
      handler = (c) => fail(c, 403, { message: "Required role: ADMIN" });

      await expect(api.get("/audit-logs")).rejects.toBeInstanceOf(AxiosError);

      expect(localStorage.getItem("accessToken")).toBe("acc");
      expect(redirect).not.toHaveBeenCalled();
    });

    it("lets the login page handle its own 403 (no redirect loop)", async () => {
      handler = (c) => fail(c, 403, { code: "TENANT_SUSPENDED" });
      await expect(api.post("/auth/login", {})).rejects.toBeInstanceOf(
        AxiosError,
      );
      expect(redirect).not.toHaveBeenCalled();
    });

    it("refresh rejected because the company was suspended → reason is kept", async () => {
      localStorage.setItem("refreshToken", "ref-1");
      vi.spyOn(axios, "post").mockRejectedValue(
        new AxiosError("x", "ERR", undefined, null, {
          data: { code: "TENANT_SUSPENDED" },
          status: 403,
          statusText: "",
          headers: {},
          config: {} as InternalAxiosRequestConfig,
        }),
      );
      handler = (c) => fail(c, 401);

      await expect(api.get("/orders")).rejects.toBeInstanceOf(AxiosError);
      expect(redirect).toHaveBeenCalledWith("/login?reason=TENANT_SUSPENDED");
    });
  });

  it("a wrong password (401 on /auth/login) does not trigger a refresh", async () => {
    const post = vi.spyOn(axios, "post");
    handler = (c) => fail(c, 401);

    await expect(api.post("/auth/login", {})).rejects.toBeInstanceOf(
      AxiosError,
    );

    expect(post).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  describe("on 401", () => {
    it("refreshes the token and retries the original request once", async () => {
      localStorage.setItem("accessToken", "expired");
      localStorage.setItem("refreshToken", "ref-1");
      const post = vi.spyOn(axios, "post").mockResolvedValue({
        data: { accessToken: "fresh", refreshToken: "ref-2" },
      });
      let calls = 0;
      handler = (c) => (calls++ === 0 ? fail(c, 401) : ok(c, { id: 1 }));

      const res = await api.get("/orders/1");

      expect(post).toHaveBeenCalledWith(
        "http://localhost:3000/api/auth/refresh",
        {
          refreshToken: "ref-1",
        },
      );
      expect(res.data).toEqual({ id: 1 });
      expect(adapter).toHaveBeenCalledTimes(2);
      expect(authHeaderOf(1)).toBe("Bearer fresh");
      expect(localStorage.getItem("accessToken")).toBe("fresh");
      expect(localStorage.getItem("refreshToken")).toBe("ref-2");
    });

    it("parallel 401s share ONE refresh call (rotated token is not reused)", async () => {
      localStorage.setItem("accessToken", "expired");
      localStorage.setItem("refreshToken", "ref-1");
      let resolveRefresh!: (v: unknown) => void;
      const post = vi.spyOn(axios, "post").mockReturnValue(
        new Promise((r) => {
          resolveRefresh = r;
        }) as never,
      );
      handler = (c) =>
        c.headers.Authorization === "Bearer fresh"
          ? ok(c, { url: c.url })
          : fail(c, 401);

      const pending = Promise.all([
        api.get("/orders"),
        api.get("/customers"),
        api.get("/dashboard/summary"),
      ]);
      await vi.waitFor(() => expect(post).toHaveBeenCalledTimes(1));
      resolveRefresh({ data: { accessToken: "fresh", refreshToken: "ref-2" } });
      const results = await pending;

      expect(post).toHaveBeenCalledTimes(1);
      expect(results.map((r) => r.data.url)).toEqual([
        "/orders",
        "/customers",
        "/dashboard/summary",
      ]);
      expect(redirect).not.toHaveBeenCalled();
      expect(localStorage.getItem("refreshToken")).toBe("ref-2");
    });

    it("a later 401 after a finished refresh triggers a new refresh", async () => {
      localStorage.setItem("refreshToken", "ref-1");
      const post = vi
        .spyOn(axios, "post")
        .mockResolvedValueOnce({
          data: { accessToken: "a1", refreshToken: "ref-2" },
        })
        .mockResolvedValueOnce({
          data: { accessToken: "a2", refreshToken: "ref-3" },
        });
      let calls = 0;
      handler = (c) => (calls++ % 2 === 0 ? fail(c, 401) : ok(c));

      await api.get("/orders");
      await api.get("/orders");

      expect(post).toHaveBeenCalledTimes(2);
      expect(post).toHaveBeenLastCalledWith(
        "http://localhost:3000/api/auth/refresh",
        {
          refreshToken: "ref-2",
        },
      );
    });

    it("keeps the old refresh token if the server does not rotate it", async () => {
      localStorage.setItem("refreshToken", "ref-1");
      vi.spyOn(axios, "post").mockResolvedValue({
        data: { accessToken: "fresh" },
      });
      let calls = 0;
      handler = (c) => (calls++ === 0 ? fail(c, 401) : ok(c));

      await api.get("/orders");

      expect(localStorage.getItem("refreshToken")).toBe("ref-1");
    });

    it("does not retry more than once", async () => {
      localStorage.setItem("refreshToken", "ref-1");
      vi.spyOn(axios, "post").mockResolvedValue({
        data: { accessToken: "fresh" },
      });
      handler = (c) => fail(c, 401);

      await expect(api.get("/orders")).rejects.toMatchObject({
        response: { status: 401 },
      });
      expect(adapter).toHaveBeenCalledTimes(2);
    });

    it("clears the session when there is no refresh token", async () => {
      localStorage.setItem("accessToken", "expired");
      const post = vi.spyOn(axios, "post");
      handler = (c) => fail(c, 401);

      await expect(api.get("/orders")).rejects.toBeInstanceOf(AxiosError);
      expect(post).not.toHaveBeenCalled();
      expect(localStorage.getItem("accessToken")).toBeNull();
    });

    it("clears both tokens when the refresh call fails", async () => {
      localStorage.setItem("accessToken", "expired");
      localStorage.setItem("refreshToken", "revoked");
      vi.spyOn(axios, "post").mockRejectedValue(new Error("401"));
      handler = (c) => fail(c, 401);

      await expect(api.get("/orders")).rejects.toBeInstanceOf(AxiosError);
      expect(localStorage.getItem("accessToken")).toBeNull();
      expect(localStorage.getItem("refreshToken")).toBeNull();
    });
  });
});
