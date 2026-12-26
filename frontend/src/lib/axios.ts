import axios, { type InternalAxiosRequestConfig } from "axios";
import { forceLogout, lockReasonOf } from "./session";

// Vite inject lúc build — nếu không có thì dùng production URL
const BASE_URL =
  import.meta.env.VITE_API_URL ||
  "https://crm-system-2026-5nqq.onrender.com/api";

const api = axios.create({
  baseURL: BASE_URL,
});

api.interceptors.request.use((config) => {
  const token =
    localStorage.getItem("accessToken") || localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// /auth/* tự xử lý lỗi của nó (sai mật khẩu = 401 không phải "token hết hạn")
const isAuthRoute = (config?: InternalAxiosRequestConfig) =>
  !!config?.url?.startsWith("/auth/");

// Refresh token chỉ dùng được 1 lần (server xoay vòng). Khi nhiều request cùng
// nhận 401 (vd. dashboard gọi song song), chỉ gửi MỘT lần /auth/refresh và cho
// tất cả request chờ chung kết quả — nếu không, các lần sau sẽ dùng token đã bị
// xoay và người dùng bị đăng xuất oan.
let refreshInFlight: Promise<string> | null = null;

function refreshAccessToken(refreshToken: string): Promise<string> {
  refreshInFlight ??= axios
    .post(`${BASE_URL}/auth/refresh`, { refreshToken })
    .then((res) => {
      localStorage.setItem("accessToken", res.data.accessToken);
      if (res.data.refreshToken) {
        localStorage.setItem("refreshToken", res.data.refreshToken);
      }
      return res.data.accessToken as string;
    })
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config as
      (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;

    // Công ty bị tạm ngưng / tài khoản bị khoá → thông báo rồi đăng xuất
    const lockReason = lockReasonOf(error);
    if (lockReason && !isAuthRoute(originalRequest)) {
      forceLogout(lockReason);
      return Promise.reject(error);
    }

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isAuthRoute(originalRequest)
    ) {
      originalRequest._retry = true;

      const refreshToken = localStorage.getItem("refreshToken");
      if (!refreshToken) {
        forceLogout("SESSION_EXPIRED");
        return Promise.reject(error);
      }

      try {
        const newAccessToken = await refreshAccessToken(refreshToken);
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        forceLogout(lockReasonOf(refreshError) ?? "SESSION_EXPIRED");
        return Promise.reject(error);
      }
    }

    return Promise.reject(error);
  },
);

export default api;
