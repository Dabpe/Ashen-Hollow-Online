import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";

const cmd = process.env.ASHEN_PYTHON ?? "python";
const cwd = fileURLToPath(new URL("..", import.meta.url));
const kitURL = process.env.ASHEN_WIFI_TEST_URL;
const clocks = { ASHEN_NIGHT_MS: "2200", ASHEN_DAWN_MS: "6500", ASHEN_CHARACTER_MS: "16000", ASHEN_ROLE_MS: "12000", ASHEN_MATCH_SLOT_MS: "5700",
  ASHEN_CONFESSION_MS: "5200", ASHEN_CONSPIRACY_MS: "6500" };
export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  workers: 2,
  use: {
    baseURL: kitURL ?? "http://127.0.0.1:8011",
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  webServer: kitURL ? undefined : [{
    command: `${cmd} -m uvicorn backend.tests.browser_server:app --host 127.0.0.1 --port 8011`,
    cwd,
    env: {...clocks, ASHEN_MODE: "lan", ASHEN_LAN_ORIGIN: "http://127.0.0.1:8011"},
    url: "http://127.0.0.1:8011/api/health",
    reuseExistingServer: false,
  }, {
    command: `${cmd} -m backend.tests.friends_server`,
    cwd,
    env: {...clocks, ASHEN_CONSPIRACY_MS: "15000"},
    port: 8012,
    reuseExistingServer: false,
  }],
});
