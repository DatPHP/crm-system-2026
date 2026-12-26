import { beforeEach, describe, expect, it, vi } from "vitest";

// Store tính theme ban đầu lúc import → mỗi test import lại module
async function loadStore() {
  vi.resetModules();
  return (await import("./theme.store")).useThemeStore;
}

function mockSystemDark(dark: boolean) {
  vi.mocked(window.matchMedia).mockImplementation(
    (query: string) => ({ matches: dark, media: query }) as MediaQueryList,
  );
}

beforeEach(() => {
  document.documentElement.classList.remove("dark");
  mockSystemDark(false);
});

describe("useThemeStore", () => {
  it("uses the saved theme first", async () => {
    localStorage.setItem("theme", "dark");
    const store = await loadStore();

    expect(store.getState().theme).toBe("dark");
    expect(document.documentElement).toHaveClass("dark");
  });

  it("falls back to the system preference", async () => {
    mockSystemDark(true);
    const store = await loadStore();

    expect(store.getState().theme).toBe("dark");
    expect(localStorage.getItem("theme")).toBe("dark");
  });

  it("defaults to light", async () => {
    const store = await loadStore();

    expect(store.getState().theme).toBe("light");
    expect(document.documentElement).not.toHaveClass("dark");
  });

  it("toggle() flips the theme, the <html> class and localStorage", async () => {
    const store = await loadStore();

    store.getState().toggle();
    expect(store.getState().theme).toBe("dark");
    expect(document.documentElement).toHaveClass("dark");
    expect(localStorage.getItem("theme")).toBe("dark");

    store.getState().toggle();
    expect(store.getState().theme).toBe("light");
    expect(document.documentElement).not.toHaveClass("dark");
  });

  it("setTheme() applies the given theme", async () => {
    const store = await loadStore();
    store.getState().setTheme("dark");
    expect(localStorage.getItem("theme")).toBe("dark");
  });
});
