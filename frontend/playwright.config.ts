import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";

const cmd = process.env.ASHEN_PYTHON ?? "python";
export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  workers: 2,
  use: {
    baseURL: "http://127.0.0.1:8011",
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  webServer: {
    command: `${cmd} -m uvicorn backend.tests.browser_server:app --host 127.0.0.1 --port 8011`,
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    env: { ASHEN_NIGHT_MS: "2200", ASHEN_DAWN_MS: "6000", ASHEN_MATCH_SLOT_MS: "5700", ASHEN_CONFESSION_MS: "5200", ASHEN_CONSPIRACY_MS: "6500" },
    url: "http://127.0.0.1:8011/api/health",
    reuseExistingServer: false,
  },
});
