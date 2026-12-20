import config from "./playwright.smoke.config";
export default { ...config, testDir: "./e2e", testMatch: "team-shift.spec.ts" };
