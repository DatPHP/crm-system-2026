import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../utils/download", () => ({ downloadFile: vi.fn() }));

import { toast } from "sonner";
import { downloadFile } from "../utils/download";
import ExportButton from "./ExportButton";

const blob = new Blob(["x"]);

function setup(onExport = vi.fn().mockResolvedValue(blob)) {
  render(
    <ExportButton
      options={[
        { label: "Excel", icon: "excel", onExport, filename: "orders.xlsx" },
        { label: "PDF", icon: "pdf", onExport: vi.fn(), filename: "orders.pdf" },
      ]}
    />,
  );
  return onExport;
}

beforeEach(() => vi.clearAllMocks());

describe("ExportButton", () => {
  it("opens and closes the menu", async () => {
    setup();
    expect(screen.queryByText("Excel")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Export/ }));
    expect(screen.getByText("Excel")).toBeInTheDocument();
    expect(screen.getByText("PDF")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Export/ }));
    expect(screen.queryByText("Excel")).not.toBeInTheDocument();
  });

  it("downloads the file and shows a success toast", async () => {
    const onExport = setup();

    await userEvent.click(screen.getByRole("button", { name: /Export/ }));
    await userEvent.click(screen.getByText("Excel"));

    await waitFor(() =>
      expect(downloadFile).toHaveBeenCalledWith(blob, "orders.xlsx"),
    );
    expect(onExport).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith("orders.xlsx downloaded!");
    expect(screen.queryByText("Excel")).not.toBeInTheDocument();
  });

  it("shows 'Exporting...' while waiting and disables the button", async () => {
    let resolve!: (b: Blob) => void;
    setup(vi.fn(() => new Promise<Blob>((r) => (resolve = r))));

    await userEvent.click(screen.getByRole("button", { name: /Export/ }));
    await userEvent.click(screen.getByText("Excel"));

    const button = screen.getByRole("button", { name: /Exporting/ });
    expect(button).toBeDisabled();

    resolve(blob);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Export/ })).toBeEnabled(),
    );
  });

  it("shows an error toast when the export fails", async () => {
    setup(vi.fn().mockRejectedValue(new Error("500")));

    await userEvent.click(screen.getByRole("button", { name: /Export/ }));
    await userEvent.click(screen.getByText("Excel"));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Export failed"));
    expect(downloadFile).not.toHaveBeenCalled();
  });
});
