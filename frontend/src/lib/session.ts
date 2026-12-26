import { queryClient } from "./queryClient";

/** Mã lỗi backend trả về khi tài khoản / công ty bị khoá (HTTP 403). */
export type LogoutReason =
  | "TENANT_SUSPENDED"
  | "USER_DEACTIVATED"
  | "SESSION_EXPIRED";

export const LOGOUT_MESSAGES: Record<LogoutReason, string> = {
  TENANT_SUSPENDED:
    "Tài khoản công ty của bạn đã bị tạm ngưng. Vui lòng liên hệ quản trị viên nền tảng.",
  USER_DEACTIVATED:
    "Tài khoản của bạn đã bị khoá. Vui lòng liên hệ quản trị viên công ty.",
  SESSION_EXPIRED: "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.",
};

export function isLogoutReason(value: unknown): value is LogoutReason {
  return typeof value === "string" && value in LOGOUT_MESSAGES;
}

/** Lấy mã khoá tài khoản từ lỗi axios (403 + body.code), nếu có. */
export function lockReasonOf(error: unknown): LogoutReason | null {
  const res = (error as { response?: { status?: number; data?: { code?: unknown } } })
    ?.response;
  if (res?.status !== 403) return null;
  const code = res.data?.code;
  return code === "TENANT_SUSPENDED" || code === "USER_DEACTIVATED"
    ? code
    : null;
}

const AUTH_KEYS = ["accessToken", "refreshToken", "token", "auth-storage"];
const endHooks = new Set<() => void>();

/** Đăng ký việc cần làm khi phiên kết thúc (vd. ngắt socket). */
export function onSessionEnd(fn: () => void): () => void {
  endHooks.add(fn);
  return () => endHooks.delete(fn);
}

/** Xoá toàn bộ dấu vết phiên ở trình duyệt: token, store persist, cache, socket. */
export function clearLocalSession(): void {
  AUTH_KEYS.forEach((key) => localStorage.removeItem(key));
  queryClient.clear();
  endHooks.forEach((fn) => fn());
}

/** Điều hướng cứng (tách ra để test thay thế được). */
export const browser = {
  redirect(url: string) {
    window.location.href = url;
  },
};

/** Đăng xuất cưỡng bức rồi về trang login kèm lý do để hiển thị. */
export function forceLogout(reason: LogoutReason): void {
  clearLocalSession();
  browser.redirect(`/login?reason=${reason}`);
}
