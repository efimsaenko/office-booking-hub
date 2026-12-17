import { test, expect } from "@playwright/test";

for (const [id, width] of [["22", 390], ["14", 1440]] as const) {
  test("Карта и переговорные • профиль " + id, async ({ page }) => {
    await page.setViewportSize({ width, height: 880 });
    await page.goto("/login");
    await page.locator('form:has(input[value="e-demo' + id + '"]) button').first().click();
    await expect(page).not.toHaveURL(/\/login/);
    await page.goto("/map");
    await expect(page.locator('[id^="map-room-"]').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    for (const route of ["/rooms", "/calendar", "/activities", id === "14" ? "/admin" : "/desks"]) {
      const result = await page.goto(route);
      expect(result?.ok()).toBeTruthy();
      expect(new URL(page.url()).pathname).toBe(route);
      await expect(page.locator("body")).not.toContainText(/Кедр|Сосна/);
    }
  });
}
