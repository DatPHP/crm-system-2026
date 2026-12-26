import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../lib/axios", () => ({ default: { post: vi.fn() } }));

import api from "../lib/axios";
import { useAuthStore } from "./auth.store";
import { queryClient } from "../lib/queryClient";

const user = { id: 1, name: "Admin", email: "a@b.c", role: "SUPER_ADMIN" };
const post = vi.mocked(api.post);

beforeEach(() => {
  useAuthStore.setState({ user: null, accessToken: null, refreshToken: null });
  post.mockReset();
});

describe("useAuthStore", () => {
  it("setAuth() stores tokens in state and localStorage", () => {
    localStorage.setItem("token", "legacy");

    useAuthStore.getState().setAuth(user, "acc", "ref");

    const state = useAuthStore.getState();
    expect(state.user).toEqual(user);
    expect(state.accessToken).toBe("acc");
    expect(localStorage.getItem("accessToken")).toBe("acc");
    expect(localStorage.getItem("refreshToken")).toBe("ref");
    expect(localStorage.getItem("token")).toBeNull();
  });

  it("persists the user (incl. role) so it survives a reload", () => {
    useAuthStore.getState().setAuth(user, "acc", "ref");

    const persisted = JSON.parse(localStorage.getItem("auth-storage")!) as {
      state: { user: typeof user };
    };
    expect(persisted.state.user.role).toBe("SUPER_ADMIN");
  });

  it("rehydrates the user from localStorage", async () => {
    localStorage.setItem(
      "auth-storage",
      JSON.stringify({
        state: { user, accessToken: "acc", refreshToken: "ref" },
        version: 0,
      }),
    );

    await useAuthStore.persist.rehydrate();

    expect(useAuthStore.getState().user?.role).toBe("SUPER_ADMIN");
  });

  it("setAuth() drops the previous session's cached data (other company)", () => {
    queryClient.setQueryData(["customers"], ["Company A customer"]);

    useAuthStore.getState().setAuth(
      { ...user, tenant: { id: 2, name: "B", slug: "b", plan: "FREE" } },
      "acc",
      "ref",
    );

    expect(queryClient.getQueryData(["customers"])).toBeUndefined();
    expect(useAuthStore.getState().user?.tenant?.name).toBe("B");
  });

  describe("isAuthenticated()", () => {
    it("is false with no token anywhere", () => {
      expect(useAuthStore.getState().isAuthenticated()).toBe(false);
    });

    it("is true with a token in state", () => {
      useAuthStore.setState({ accessToken: "acc" });
      expect(useAuthStore.getState().isAuthenticated()).toBe(true);
    });

    it("is true with only a localStorage token (set by axios refresh)", () => {
      localStorage.setItem("accessToken", "acc");
      expect(useAuthStore.getState().isAuthenticated()).toBe(true);
    });
  });

  describe("logout()", () => {
    it("revokes the refresh token on the server and clears everything", async () => {
      useAuthStore.getState().setAuth(user, "acc", "ref");
      post.mockResolvedValue({});

      await useAuthStore.getState().logout();

      expect(post).toHaveBeenCalledWith("/auth/logout", { refreshToken: "ref" });
      expect(useAuthStore.getState().user).toBeNull();
      expect(localStorage.getItem("accessToken")).toBeNull();
      expect(localStorage.getItem("refreshToken")).toBeNull();
    });

    it("also clears the query cache so the next user starts clean", async () => {
      useAuthStore.getState().setAuth(user, "acc", "ref");
      queryClient.setQueryData(["orders"], ["secret"]);
      post.mockResolvedValue({});

      await useAuthStore.getState().logout();

      expect(queryClient.getQueryData(["orders"])).toBeUndefined();
    });

    it("still clears the session if the server call fails", async () => {
      useAuthStore.getState().setAuth(user, "acc", "ref");
      post.mockRejectedValue(new Error("network"));

      await useAuthStore.getState().logout();

      expect(useAuthStore.getState().accessToken).toBeNull();
    });

    it("skips the server call without a refresh token", async () => {
      await useAuthStore.getState().logout();
      expect(post).not.toHaveBeenCalled();
    });
  });
});
