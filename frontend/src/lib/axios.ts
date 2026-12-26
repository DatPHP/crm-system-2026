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

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean })
      | undefined;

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
        const res = await axios.post(`${BASE_URL}/auth/refresh`, {
          refreshToken,
        });
        const newAccessToken = res.data.accessToken;
        localStorage.setItem("accessToken", newAccessToken);
        if (res.data.refreshToken) {
          localStorage.setItem("refreshToken", res.data.refreshToken);
        }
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
