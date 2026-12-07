import { defineConfig } from "@playwright/test";
import path from "node:path";

export default defineConfig({
  testDir: "./e2e/ui",
  testMatch: "table-mutations.spec.ts",
  fullyParallel: true,
  workers: 2,
  reporter: "list",
  outputDir: "./logs/table-test-results",
  use: {
    baseURL: "http://127.0.0.1:5191",
    browserName: "chromium",
    channel: process.platform === "win32" ? "msedge" : undefined,
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5191 --strictPort",
    cwd: path.resolve(__dirname, "packages/client"),
    url: "http://127.0.0.1:5191",
    env: { VITE_API_URL: "/api/v1" },
    reuseExistingServer: false,
  },
});
