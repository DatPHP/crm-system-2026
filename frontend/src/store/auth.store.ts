import { create } from "zustand";
import { persist } from "zustand/middleware";
import api from "../lib/axios";
import { clearLocalSession } from "../lib/session";
import { queryClient } from "../lib/queryClient";

export interface AuthTenant {
  id: number;
  name: string;
  slug: string;
  plan: string;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: string;
  avatar?: string | null;
  isPlatformAdmin?: boolean;
  tenant?: AuthTenant | null;
}

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  setAuth: (user: AuthUser, accessToken: string, refreshToken: string) => void;
  logout: () => Promise<void>;
  isAuthenticated: () => boolean;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      refreshToken: null,

      setAuth: (user, accessToken, refreshToken) => {
        // Phiên mới (có thể là công ty khác) → không dùng lại cache của phiên trước
        queryClient.clear();
        // Vẫn giữ localStorage riêng cho axios interceptor đọc trực tiếp
        localStorage.setItem("accessToken", accessToken);
        localStorage.setItem("refreshToken", refreshToken);
        localStorage.removeItem("token");
        set({ user, accessToken, refreshToken });
      },

      logout: async () => {
        const refreshToken = get().refreshToken;
        if (refreshToken) {
          try {
            await api.post("/auth/logout", { refreshToken });
          } catch {
            // vẫn xoá phiên ở client dù server lỗi
          }
        }
        clearLocalSession();
        set({ user: null, accessToken: null, refreshToken: null });
      },

      isAuthenticated: () => {
        const storeToken = get().accessToken;
        const localToken =
          localStorage.getItem("accessToken") || localStorage.getItem("token");
        return !!(storeToken || localToken);
      },
    }),
    {
      name: "auth-storage", // key trong localStorage
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
      }),
    },
  ),
);
