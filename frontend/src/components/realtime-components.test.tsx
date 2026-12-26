import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";

// ─── Mocks ──────────────────────────────────────────────
type Handler = () => void;
const socketHandlers: Record<string, Handler> = {};
const fakeSocket = {
  on: vi.fn((e: string, cb: Handler) => {
    socketHandlers[e] = cb;
  }),
  off: vi.fn(),
};
const socketState = { socket: fakeSocket, connected: false };

vi.mock("../hooks/useSocket", () => ({ useSocket: () => socketState }));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), info: vi.fn(), warning: vi.fn(), error: vi.fn() },
}));
vi.mock("../services/notification.service", () => ({
  notificationService: {
    getAll: vi.fn(),
    markAsRead: vi.fn().mockResolvedValue({}),
    markAllAsRead: vi.fn().mockResolvedValue({}),
    remove: vi.fn().mockResolvedValue({}),
    clearRead: vi.fn().mockResolvedValue({}),
  },
}));
vi.mock("../services/user.service", () => ({
  userService: { getProfile: vi.fn() },
}));
vi.mock("../lib/axios", () => ({ default: { post: vi.fn() } }));

import { toast } from "sonner";
import { notificationService } from "../services/notification.service";
import { userService } from "../services/user.service";
import { useAuthStore } from "../store/auth.store";
import ConnectionStatus from "./ConnectionStatus";
import NotificationBell from "./NotificationBell";
import Header from "./Header";

const svc = vi.mocked(notificationService);

const minutesAgo = (m: number) =>
  new Date(Date.now() - m * 60_000).toISOString();

const notifications = [
  {
    id: 1,
    type: "order_created",
    title: "Order ORD-1 created",
    message: "New order",
    isRead: false,
    createdAt: minutesAgo(0),
    metadata: { orderId: 11 },
  },
  {
    id: 2,
    type: "order_paid",
    title: "Order ORD-2 paid",
    message: "Paid",
    isRead: true,
    createdAt: minutesAgo(5),
    metadata: {},
  },
  {
    id: 3,
    type: "unknown_type",
    title: "Old one",
    message: "Old",
    isRead: true,
    createdAt: minutesAgo(60 * 3),
  },
  {
    id: 4,
    type: "order_cancelled",
    title: "Ancient",
    message: "Very old",
    isRead: true,
    createdAt: minutesAgo(60 * 24 * 2),
  },
];

function renderWithProviders(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={ui} />
          <Route path="/orders/:id" element={<p>Order page</p>} />
          <Route path="/profile" element={<p>Profile page</p>} />
          <Route path="/login" element={<p>Login page</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { invalidate };
}

beforeEach(() => {
  vi.clearAllMocks();
  socketState.connected = false;
  svc.getAll.mockResolvedValue({ notifications, unreadCount: 1 });
});

// ─── ConnectionStatus ───────────────────────────────────
describe("ConnectionStatus", () => {
  it("shows Connecting... then Live", () => {
    const { rerender } = render(
      <QueryClientProvider client={new QueryClient()}>
        <ConnectionStatus />
      </QueryClientProvider>,
    );
    expect(screen.getByText("Connecting...")).toBeInTheDocument();

    socketState.connected = true;
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <ConnectionStatus />
      </QueryClientProvider>,
    );
    expect(screen.getByText("Live")).toBeInTheDocument();
    expect(screen.getByTitle("Real-time connected")).toBeInTheDocument();
  });
});

// ─── NotificationBell ───────────────────────────────────
describe("NotificationBell", () => {
  const openBell = async () => {
    await userEvent.click(await screen.findByTitle("Notifications"));
  };

  it("shows the unread badge", async () => {
    renderWithProviders(<NotificationBell />);
    const bell = screen.getByTitle("Notifications");
    expect(await within(bell).findByText("1")).toBeInTheDocument();
  });

  it("caps the badge at 99+", async () => {
    svc.getAll.mockResolvedValue({ notifications: [], unreadCount: 150 });
    renderWithProviders(<NotificationBell />);
    expect(await screen.findByText("99+")).toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    svc.getAll.mockResolvedValue({ notifications: [], unreadCount: 0 });
    renderWithProviders(<NotificationBell />);
    await openBell();
    expect(await screen.findByText("No notifications yet")).toBeInTheDocument();
  });

  it("lists notifications with relative times", async () => {
    renderWithProviders(<NotificationBell />);
    await openBell();

    expect(await screen.findByText("Order ORD-1 created")).toBeInTheDocument();
    expect(screen.getByText("1 new")).toBeInTheDocument();
    expect(screen.getByText("just now")).toBeInTheDocument();
    expect(screen.getByText("5m ago")).toBeInTheDocument();
    expect(screen.getByText("3h ago")).toBeInTheDocument();
    expect(screen.getByText("2d ago")).toBeInTheDocument();
    expect(screen.getByText("Showing last 4 notifications")).toBeInTheDocument();
  });

  it("clicking an unread order notification marks it read and opens the order", async () => {
    renderWithProviders(<NotificationBell />);
    await openBell();

    await userEvent.click(await screen.findByText("Order ORD-1 created"));

    expect(svc.markAsRead.mock.calls[0][0]).toBe(1);
    expect(await screen.findByText("Order page")).toBeInTheDocument();
  });

  it("clicking a read notification without an order does nothing", async () => {
    renderWithProviders(<NotificationBell />);
    await openBell();

    await userEvent.click(await screen.findByText("Order ORD-2 paid"));

    expect(svc.markAsRead).not.toHaveBeenCalled();
    expect(screen.getByText("Order ORD-2 paid")).toBeInTheDocument();
  });

  it("mark all as read and clear read call the API and toast", async () => {
    renderWithProviders(<NotificationBell />);
    await openBell();

    await userEvent.click(await screen.findByTitle("Mark all as read"));
    await userEvent.click(screen.getByTitle("Clear read"));

    await waitFor(() => {
      expect(svc.markAllAsRead).toHaveBeenCalled();
      expect(svc.clearRead).toHaveBeenCalled();
    });
    expect(toast.success).toHaveBeenCalledWith("All marked as read");
    expect(toast.success).toHaveBeenCalledWith("Cleared read notifications");
  });

  it("deleting one notification does not trigger navigation", async () => {
    renderWithProviders(<NotificationBell />);
    await openBell();

    const item = (await screen.findByText("Order ORD-1 created")).closest(
      "div.cursor-pointer",
    ) as HTMLElement;
    await userEvent.click(within(item).getByRole("button"));

    await waitFor(() => expect(svc.remove.mock.calls[0][0]).toBe(1));
    expect(screen.queryByText("Order page")).not.toBeInTheDocument();
  });

  it("closes when clicking outside", async () => {
    renderWithProviders(
      <div>
        <p>outside</p>
        <NotificationBell />
      </div>,
    );
    await openBell();
    expect(await screen.findByText("Order ORD-1 created")).toBeInTheDocument();

    await userEvent.click(screen.getByText("outside"));

    expect(screen.queryByText("Order ORD-1 created")).not.toBeInTheDocument();
  });

  it("does not open its own socket subscription (useRealtime handles it)", async () => {
    renderWithProviders(<NotificationBell />);
    await screen.findByTitle("Notifications");

    expect(fakeSocket.on).not.toHaveBeenCalled();
  });
});

// ─── Header ─────────────────────────────────────────────
describe("Header", () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: { id: 1, name: "admin", email: "a@b.c", role: "ADMIN" },
      refreshToken: null,
    });
    svc.getAll.mockResolvedValue({ notifications: [], unreadCount: 0 });
  });

  it("shows the initial when there is no avatar", async () => {
    vi.mocked(userService.getProfile).mockResolvedValue({
      id: 1,
      name: "admin",
      email: "a@b.c",
      role: "ADMIN",
      avatar: null,
      isActive: true,
      createdAt: "",
    });
    renderWithProviders(<Header onToggleSidebar={vi.fn()} />);
    expect(await screen.findByText("A")).toBeInTheDocument();
  });

  it("prefers the profile name and avatar", async () => {
    vi.mocked(userService.getProfile).mockResolvedValue({
      id: 1,
      name: "Jane",
      email: "jane@b.c",
      role: "ADMIN",
      avatar: "https://cdn/a.png",
      isActive: true,
      createdAt: "",
    });
    renderWithProviders(<Header onToggleSidebar={vi.fn()} />);
    expect(await screen.findByRole("img", { name: "Jane" })).toHaveAttribute(
      "src",
      "https://cdn/a.png",
    );
  });

  it("toggles the sidebar", async () => {
    vi.mocked(userService.getProfile).mockResolvedValue(undefined as never);
    const onToggle = vi.fn();
    renderWithProviders(<Header onToggleSidebar={onToggle} />);

    await userEvent.click(screen.getAllByRole("button")[0]);

    expect(onToggle).toHaveBeenCalled();
  });

  it("navigates to the profile page from the dropdown", async () => {
    vi.mocked(userService.getProfile).mockResolvedValue(undefined as never);
    renderWithProviders(<Header onToggleSidebar={vi.fn()} />);

    await userEvent.click(screen.getByRole("button", { name: /admin/ }));
    await userEvent.click(screen.getByRole("button", { name: /Profile/ }));

    expect(await screen.findByText("Profile page")).toBeInTheDocument();
  });

  it("logs out and redirects to /login", async () => {
    vi.mocked(userService.getProfile).mockResolvedValue(undefined as never);
    renderWithProviders(<Header onToggleSidebar={vi.fn()} />);

    await userEvent.click(screen.getByRole("button", { name: /admin/ }));
    await userEvent.click(screen.getByRole("button", { name: /Logout/ }));

    expect(await screen.findByText("Login page")).toBeInTheDocument();
    expect(useAuthStore.getState().user).toBeNull();
    expect(toast.success).toHaveBeenCalledWith("Đã đăng xuất");
  });
});
