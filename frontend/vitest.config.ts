import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

// Chạy qua `npm test` (scripts/vitest.mjs) để tránh lỗi chữ hoa/thường ổ đĩa trên Windows
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    restoreMocks: true,
    env: {
      VITE_API_URL: "http://localhost:3000/api",
    },
    coverage: {
      provider: "v8",
      reporter: ["text", "text-summary", "html"],
      // Unit test phủ phần logic; các page lớn do Playwright E2E phủ
      include: [
        "src/lib/**",
        "src/store/**",
        "src/hooks/**",
        "src/services/**",
        "src/utils/**",
        "src/routes/**",
        "src/components/**",
      ],
      exclude: ["src/components/ui/**", "src/**/*.test.{ts,tsx}"],
    },
  },
});
