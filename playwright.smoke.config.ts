import { randomUUID } from "node:crypto";
import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3216";
// Playwright повторно читает конфигурацию в worker. Наследуем ID прогона от родителя.
const runId = process.env.HUB_SMOKE_RUN_ID ??= randomUUID();
const snapshot = "data/smoke-" + runId + ".db";

export default defineConfig({
  testDir: "./smoke",
  workers: 1,
  retries: 0,
  maxFailures: 1,
  timeout: 60000,
  expect: { timeout: 10000 },
  projects: [{ name: "edge", metadata: { snapshot } }],
  use: { baseURL, channel: "msedge", locale: "ru-RU", timezoneId: "Europe/Moscow" },
  webServer: {
    command: "node smoke/snapshot.mjs && node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3216",
    url: baseURL + "/login",
    reuseExistingServer: false,
    env: {
      DATABASE_URL: "file:./" + snapshot,
      HUB_AUTH_MODE: "demo",
      HUB_PUBLIC_URL: baseURL,
      HUB_SUPPORT_URL: "",
      SMTP_URL: "",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
