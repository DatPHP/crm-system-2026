import { describe, expect, it, vi } from "vitest";
import { downloadFile } from "./download";
import { cn } from "../lib/utils";

describe("downloadFile", () => {
  it("clicks a temporary link with the blob URL, then cleans up", () => {
    const createObjectURL = vi.fn(() => "blob:fake");
    const revokeObjectURL = vi.fn();
    Object.assign(window.URL, { createObjectURL, revokeObjectURL });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    const blob = new Blob(["x"]);

    downloadFile(blob, "orders.xlsx");

    expect(createObjectURL).toHaveBeenCalledWith(blob);
    const link = click.mock.contexts[0] as HTMLAnchorElement;
    expect(link.download).toBe("orders.xlsx");
    expect(link.href).toBe("blob:fake");
    expect(document.body.contains(link)).toBe(false);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:fake");
  });
});

describe("cn", () => {
  it("joins classes and resolves Tailwind conflicts", () => {
    const hidden = false;
    expect(cn("px-2", hidden && "hidden", "px-4")).toBe("px-4");
  });
});
