import { expect, test } from "@playwright/test";

test("Глава разработки назначает смену на своём этаже, сотрудник не видит форму", async ({page, browser}) => {
  await page.goto("/login");
  await page.locator('form:has(input[value="e-demo05"]) button').first().click();
  await expect(page).not.toHaveURL(/\/login/);
  await page.goto("/desks?office=spb");
  const panel = page.locator("details").filter({hasText:"Назначить смену команде"});
  await panel.locator("summary").click();
  await panel.locator('[name=dateKey]').selectOption({index:8});
  await expect(page).toHaveURL(/date=/);
  await expect(panel).toContainText("Разработка");
  const seat = panel.locator("[name=deskId]");
  await expect(seat.locator("option")).toHaveCount(6);
  await expect(panel).not.toContainText("П-07");
  const name = await panel.locator("[name=employeeId] option:checked").innerText();
  await seat.selectOption({index:0});
  const submit = panel.getByRole("button",{name:"Назначить смену"});
  await submit.click();
  await expect(panel.getByRole("status")).toContainText("Смена назначена");
  await expect(panel.locator("li").filter({hasText:name})).toContainText("09:00–18:00");
  await expect(submit).toBeDisabled();
  await expect(seat.locator("option")).toHaveCount(5);
  if (process.env.DOCS_SCREENSHOTS === "1") {
    await panel.screenshot({path:"docs/images/shifts.png",animations:"disabled"});
  }
  await page.reload();
  await panel.locator("summary").click();
  await expect(panel.locator("li").filter({hasText:name})).toHaveCount(1);
  const employee = await browser.newPage();
  try {
    await employee.goto("/login");
    await employee.locator('form:has(input[value="e-demo22"]) button').first().click();
    await expect(employee).not.toHaveURL(/\/login/);
    await employee.goto("/desks");
    await expect(employee.getByRole("heading",{name:/Рабочие места/}).first()).toBeVisible();
    await expect(employee.getByText("Назначить смену команде")).toHaveCount(0);
  } finally { await employee.close(); }
});
