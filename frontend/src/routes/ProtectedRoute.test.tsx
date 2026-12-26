import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../lib/axios", () => ({ default: { post: vi.fn() } }));

import ProtectedRoute from "./ProtectedRoute";
import { useAuthStore } from "../store/auth.store";

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<p>Login page</p>} />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <p>Secret dashboard</p>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  useAuthStore.setState({ user: null, accessToken: null, refreshToken: null });
});

describe("ProtectedRoute", () => {
  it("redirects to /login when not authenticated", () => {
    renderAt("/dashboard");
    expect(screen.getByText("Login page")).toBeInTheDocument();
    expect(screen.queryByText("Secret dashboard")).not.toBeInTheDocument();
  });

  it("renders children when the store has a token", () => {
    useAuthStore.setState({ accessToken: "acc" });
    renderAt("/dashboard");
    expect(screen.getByText("Secret dashboard")).toBeInTheDocument();
  });

  it("renders children with only a localStorage token", () => {
    localStorage.setItem("accessToken", "acc");
    renderAt("/dashboard");
    expect(screen.getByText("Secret dashboard")).toBeInTheDocument();
  });
});
