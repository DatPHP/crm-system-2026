/** Lấy thông báo lỗi từ response của API (NestJS: message là string hoặc string[]). */
export function apiErrorMessage(err: unknown, fallback: string): string {
  const msg = (err as { response?: { data?: { message?: unknown } } })
    ?.response?.data?.message;
  if (Array.isArray(msg) && msg.length) return String(msg[0]);
  return typeof msg === "string" && msg ? msg : fallback;
}

/** Mã lỗi máy-đọc-được (vd. TENANT_SUSPENDED) nếu có. */
export function apiErrorCode(err: unknown): unknown {
  return (err as { response?: { data?: { code?: unknown } } })?.response?.data
    ?.code;
}
