import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  browser,
  clearLocalSession,
  forceLogout,
  isLogoutReason,
  lockReasonOf,
  onSessionEnd,
} from "./session";
import { queryClient } from "./queryClient";

const err = (status: number, code?: string) => ({
  response: { status, data: code ? { code } : {} },
});

describe("session helpers", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("lockReasonOf() only recognises 403 lock codes", () => {
    expect(lockReasonOf(err(403, "TENANT_SUSPENDED"))).toBe("TENANT_SUSPENDED");
    expect(lockReasonOf(err(403, "USER_DEACTIVATED"))).toBe("USER_DEACTIVATED");
    expect(lockReasonOf(err(403))).toBeNull(); // 403 role thường → không đăng xuất
    expect(lockReasonOf(err(401, "TENANT_SUSPENDED"))).toBeNull();
    expect(lockReasonOf(new Error("network"))).toBeNull();
    expect(lockReasonOf(undefined)).toBeNull();
  });

  it("isLogoutReason() guards query-string values", () => {
    expect(isLogoutReason("SESSION_EXPIRED")).toBe(true);
    expect(isLogoutReason("<script>")).toBe(false);
    expect(isLogoutReason(null)).toBe(false);
  });

  it("clearLocalSession() wipes tokens, persisted store, query cache and runs hooks", () => {
    for (const k of ["accessToken", "refreshToken", "token", "auth-storage"]) {
      localStorage.setItem(k, "x");
    }
    localStorage.setItem("theme", "dark"); // không phải dữ liệu phiên → giữ lại
    queryClient.setQueryData(["customers"], [{ id: 1, fullName: "Company A" }]);
    const hook = vi.fn();
    const off = onSessionEnd(hook);

    clearLocalSession();

    expect(localStorage.getItem("accessToken")).toBeNull();
    expect(localStorage.getItem("refreshToken")).toBeNull();
    expect(localStorage.getItem("token")).toBeNull();
    expect(localStorage.getItem("auth-storage")).toBeNull();
    expect(localStorage.getItem("theme")).toBe("dark");
    expect(queryClient.getQueryData(["customers"])).toBeUndefined();
    expect(hook).toHaveBeenCalledTimes(1);
    off();
  });

  it("forceLogout() clears the session and redirects with the reason", () => {
    const redirect = vi.spyOn(browser, "redirect").mockImplementation(() => {});
    localStorage.setItem("accessToken", "acc");

    forceLogout("TENANT_SUSPENDED");

    expect(localStorage.getItem("accessToken")).toBeNull();
    expect(redirect).toHaveBeenCalledWith("/login?reason=TENANT_SUSPENDED");
  });
});
