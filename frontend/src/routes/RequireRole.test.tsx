import { describe, expect, it, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import RequireRole from "./RequireRole";
import { useAuthStore, type AuthUser } from "../store/auth.store";

function renderAt(user: AuthUser | null, guard: React.ReactElement) {
  useAuthStore.setState({ user });
  return render(
    <MemoryRouter initialEntries={["/secret"]}>
      <Routes>
        <Route path="/secret" element={guard} />
        <Route path="/dashboard" element={<p>dashboard</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

const base = { id: 1, name: "U", email: "u@x.y" };

describe("RequireRole", () => {
  beforeEach(() => useAuthStore.setState({ user: null }));

  it("lets allowed roles through", () => {
    renderAt(
      { ...base, role: "ADMIN" },
      <RequireRole roles={["SUPER_ADMIN", "ADMIN"]}>
        <p>team</p>
      </RequireRole>,
    );
    expect(screen.getByText("team")).toBeInTheDocument();
  });

  it("redirects other roles to the dashboard", () => {
    renderAt(
      { ...base, role: "STAFF" },
      <RequireRole roles={["SUPER_ADMIN", "ADMIN"]}>
        <p>team</p>
      </RequireRole>,
    );
    expect(screen.getByText("dashboard")).toBeInTheDocument();
  });

  it("platform pages need isPlatformAdmin, not just SUPER_ADMIN", () => {
    renderAt(
      { ...base, role: "SUPER_ADMIN", isPlatformAdmin: false },
      <RequireRole platformAdmin>
        <p>platform</p>
      </RequireRole>,
    );
    expect(screen.getByText("dashboard")).toBeInTheDocument();
  });

  it("allows platform admins", () => {
    renderAt(
      { ...base, role: "STAFF", isPlatformAdmin: true },
      <RequireRole platformAdmin>
        <p>platform</p>
      </RequireRole>,
    );
    expect(screen.getByText("platform")).toBeInTheDocument();
  });
});
