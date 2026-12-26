// Chạy vitest với cwd đã chuẩn hóa chữ hoa/thường của ổ đĩa.
// Trên Windows, terminal mở ở "c:\..." trong khi Vite resolve "C:\..." khiến
// vitest bị nạp 2 lần → "Vitest failed to find the runner".
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = realpathSync.native(join(dirname(fileURLToPath(import.meta.url)), ".."));
const bin = join(root, "node_modules", "vitest", "vitest.mjs");

const { status } = spawnSync(process.execPath, [bin, ...process.argv.slice(2)], {
  cwd: root,
  stdio: "inherit",
});
process.exit(status ?? 1);
