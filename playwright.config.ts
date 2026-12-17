import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3216";
export default defineConfig({
  testDir: "./e2e",
  timeout: 60000,
  workers: 1,
  use: { baseURL, channel: process.env.BROWSER_CHANNEL || undefined, locale: "ru-RU" },
  webServer: {
    command: "npm run start -- -p 3216",
    url: baseURL + "/login",
    reuseExistingServer: false,
  },
});
