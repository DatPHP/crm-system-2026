import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import Pagination from "./Pagination";
import SearchInput from "./SearchInput";
import EmptyState from "./EmptyState";
import DataTable from "./DataTable";
import ThemeToggle from "./ThemeToggle";
import Sidebar from "./Sidebar";
import { useThemeStore } from "../store/theme.store";
import { useAuthStore } from "../store/auth.store";

vi.mock("../lib/axios", () => ({ default: { post: vi.fn() } }));

describe("Pagination", () => {
  const renderPagination = (page: number, totalPages: number, total = 95) => {
    const onPageChange = vi.fn();
    render(
      <Pagination
        page={page}
        totalPages={totalPages}
        total={total}
        limit={10}
        onPageChange={onPageChange}
      />,
    );
    return onPageChange;
  };

  const pageButtons = () =>
    screen
      .getAllByRole("button")
      .map((b) => b.textContent)
      .filter(Boolean);

  it("renders nothing for a single page", () => {
    const { container } = render(
      <Pagination page={1} totalPages={1} total={5} limit={10} onPageChange={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the visible range, clamped to the total", () => {
    renderPagination(10, 10);
    expect(screen.getByText("91–95")).toBeInTheDocument();
    expect(screen.getByText("95")).toBeInTheDocument();
  });

  it("shows first, last and neighbours with ellipses", () => {
    renderPagination(5, 10);
    expect(pageButtons()).toEqual(["1", "4", "5", "6", "10"]);
    expect(screen.getAllByText("…")).toHaveLength(2);
  });

  it("highlights the current page", () => {
    renderPagination(5, 10);
    expect(screen.getByRole("button", { name: "5" })).toHaveClass("bg-blue-600");
  });

  it("disables prev on the first page and next on the last", () => {
    renderPagination(1, 3);
    const buttons = screen.getAllByRole("button");
    expect(buttons[0]).toBeDisabled();
    expect(buttons.at(-1)).toBeEnabled();
  });

  it("calls onPageChange for prev, next and numbered pages", async () => {
    const onPageChange = renderPagination(5, 10);
    const buttons = screen.getAllByRole("button");

    await userEvent.click(buttons[0]);
    await userEvent.click(buttons.at(-1)!);
    await userEvent.click(screen.getByRole("button", { name: "10" }));

    expect(onPageChange.mock.calls).toEqual([[4], [6], [10]]);
  });
});

describe("SearchInput", () => {
  it("emits every keystroke", async () => {
    const onChange = vi.fn();
    render(<SearchInput value="" onChange={onChange} />);

    await userEvent.type(screen.getByPlaceholderText("Search..."), "ab");

    expect(onChange.mock.calls).toEqual([["a"], ["b"]]);
  });

  it("shows a clear button only when there is a value", async () => {
    const onChange = vi.fn();
    const { rerender } = render(<SearchInput value="" onChange={onChange} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();

    rerender(<SearchInput value="abc" onChange={onChange} placeholder="Find" />);
    await userEvent.click(screen.getByRole("button"));

    expect(onChange).toHaveBeenCalledWith("");
    expect(screen.getByPlaceholderText("Find")).toHaveValue("abc");
  });
});

describe("EmptyState", () => {
  it("shows the default message", () => {
    render(<EmptyState />);
    expect(screen.getByText("No data found")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("renders a custom message and action", async () => {
    const onClick = vi.fn();
    render(<EmptyState message="No orders" action={{ label: "Create", onClick }} />);

    await userEvent.click(screen.getByRole("button", { name: "Create" }));

    expect(screen.getByText("No orders")).toBeInTheDocument();
    expect(onClick).toHaveBeenCalled();
  });
});

describe("DataTable", () => {
  type Row = { id: number; name: string; price?: number | null };
  const columns = [
    { key: "name", label: "Name" },
    { key: "price", label: "Price" },
    { key: "custom", label: "Custom", render: (r: Row) => `#${r.id}` },
  ];

  it("shows a loading state", () => {
    render(<DataTable<Row> data={[]} columns={columns} isLoading />);
    expect(screen.getByText("Loading...")).toBeInTheDocument();
  });

  it("shows an empty row when there is no data", () => {
    render(<DataTable<Row> data={[]} columns={columns} />);
    expect(screen.getByText("No data found")).toBeInTheDocument();
  });

  it("renders cells, '-' for null values and custom renderers", () => {
    render(
      <DataTable<Row>
        data={[{ id: 1, name: "iPhone", price: null }]}
        columns={columns}
      />,
    );
    expect(screen.getByText("iPhone")).toBeInTheDocument();
    expect(screen.getByText("-")).toBeInTheDocument();
    expect(screen.getByText("#1")).toBeInTheDocument();
    expect(screen.queryByText("Actions")).not.toBeInTheDocument();
  });

  it("wires edit and delete actions to the row", async () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    const row = { id: 1, name: "iPhone", price: 10 };
    render(
      <DataTable<Row> data={[row]} columns={columns} onEdit={onEdit} onDelete={onDelete} />,
    );

    const [edit, del] = screen.getAllByRole("button");
    await userEvent.click(edit);
    await userEvent.click(del);

    expect(screen.getByText("Actions")).toBeInTheDocument();
    expect(onEdit).toHaveBeenCalledWith(row);
    expect(onDelete).toHaveBeenCalledWith(row);
  });
});

describe("ThemeToggle", () => {
  it("toggles the theme on click", async () => {
    useThemeStore.setState({ theme: "light" });
    render(<ThemeToggle />);

    const button = screen.getByTitle("Switch to Dark Mode");
    await userEvent.click(button);

    expect(useThemeStore.getState().theme).toBe("dark");
    expect(screen.getByTitle("Switch to Light Mode")).toBeInTheDocument();
  });
});

describe("Sidebar", () => {
  const renderSidebar = (role: string, isOpen = true) => {
    useAuthStore.setState({
      user: { id: 1, name: "U", email: "u@x.y", role },
    });
    render(
      <MemoryRouter initialEntries={["/orders"]}>
        <Sidebar isOpen={isOpen} />
      </MemoryRouter>,
    );
  };

  it("shows the main menu and hides Audit Logs for ADMIN", () => {
    renderSidebar("ADMIN");
    for (const label of ["Dashboard", "Categories", "Products", "Customers", "Orders"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.queryByText("Audit Logs")).not.toBeInTheDocument();
  });

  it("shows Audit Logs for SUPER_ADMIN", () => {
    renderSidebar("SUPER_ADMIN");
    expect(screen.getByRole("link", { name: /Audit Logs/ })).toHaveAttribute(
      "href",
      "/audit-logs",
    );
  });

  it("highlights the active route", () => {
    renderSidebar("ADMIN");
    expect(screen.getByRole("link", { name: /Orders/ })).toHaveClass("bg-blue-600");
  });

  it("collapses to icons only", () => {
    renderSidebar("ADMIN", false);
    expect(screen.getByText("C")).toBeInTheDocument();
    expect(screen.queryByText("Dashboard")).not.toBeInTheDocument();
  });
});
