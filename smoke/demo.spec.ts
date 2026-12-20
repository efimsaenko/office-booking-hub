import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { DatabaseSync } from "node:sqlite";
import { addDaysKey, atLocal, todayKey, weekdayOf } from "../src/domain/time";

async function login(page: Page, id: "05" | "14" | "22") {
  await page.goto("/login");
  await page.locator('form:has(input[value="e-demo' + id + '"]) button').first().click();
  await expect(page).not.toHaveURL(/\/login/);
}

function count(info: TestInfo, sql: string, start: number) {
  const db = new DatabaseSync(info.project.metadata.snapshot, { readOnly: true });
  try {
    return db.prepare(sql).get(start)?.n;
  } finally {
    db.close();
  }
}

const spbRoom = "Переговорная большая (левая)";

test("Переговорки · защита от двойной брони", async ({ page }, info) => {
  let date = addDaysKey(todayKey(), 30);
  while (weekdayOf(date) > 5) date = addDaysKey(date, 1);
  const rows = () => count(info,
    "SELECT count(*) n FROM bookings WHERE room_id='spb-7-meeting-1' AND start_at=? AND status='confirmed'",
    atLocal(date, 600));
  expect(rows()).toBe(0);
  await login(page, "05");
  await page.goto("/rooms");
  const dialog = page.getByRole("dialog");
  async function book(title: string) {
    await page.getByRole("button", { name: "Забронировать" }).first().click();
    await dialog.getByLabel("Название").fill(title);
    await dialog.getByLabel("Дата").fill(date);
    for (const [label, value] of [["Начало", "10:00"], ["Конец", "10:30"]]) {
      await dialog.getByText(label, { exact: true }).locator("..").getByRole("combobox").click();
      await page.getByRole("option", { name: value, exact: true }).click();
    }
    await dialog.getByRole("combobox").filter({hasText:"Без переговорки"}).click();
    await page.getByRole("option").filter({hasText:spbRoom}).click();
    await dialog.getByRole("button", {name:"Забронировать"}).click();
  }
  await book("Планирование команды");
  await expect(dialog).toHaveCount(0);
  expect(rows()).toBe(1);
  await book("Повторная попытка");
  await expect(dialog.getByRole("alert")).toContainText("у вас уже есть переговорная");
  expect(rows()).toBe(1);
  await login(page, "22");
  await page.goto("/rooms");
  await book("Попытка другого сотрудника");
  await expect(dialog.getByRole("alert")).toContainText("уже занята в это время");
  expect(rows()).toBe(1);
});

test("Активности СПб · запись, список участников и отмена", async ({page, browser}, info) => {
  const coordinator = await browser.newPage();
  const day = todayKey();
  const start = atLocal(addDaysKey(day, 10 - weekdayOf(day)), 18 * 60);
  const rows = () => count(info,
    "SELECT count(*) n FROM activity_signups WHERE activity_id='spb-english' AND start_at=?", start);
  try {
    expect(rows()).toBe(0);
    await login(page, "22");
    await page.goto("/map");
    const activities = page.locator("#spb-activities");
    await expect(activities.getByRole("button", {name:/Подробнее/})).toHaveCount(4);
    await activities.getByRole("button", {name:"Подробнее: Английский язык"}).click();
    const slot = page.getByRole("dialog").getByRole("listitem").filter({hasText:"Следующая неделя"});
    await slot.getByRole("button", {name:"Записаться",exact:true}).click();
    await expect(slot).toContainText("Вы записаны");
    await expect(slot).toContainText("Свободно 9 из 10");
    expect(rows()).toBe(1);
    await login(coordinator, "14");
    await coordinator.goto("/admin");
    const roster = coordinator.locator("#activities details").filter({hasText:"Английский язык"}).last();
    await expect(roster).toContainText("1 из 10");
    await roster.locator("summary").click();
    await expect(roster.getByText("Участник 22")).toBeVisible();
    await page.goto("/my");
    const card = page.locator("#activities strong").filter({hasText:"Английский язык"}).locator("../..");
    await card.getByRole("button",{name:"Отменить запись"}).click();
    await expect.poll(rows).toBe(0);
    await expect(card).toHaveCount(0);
    await coordinator.reload();
    await expect(roster).toContainText("0 из 10");
    await expect(roster).not.toContainText("Участник 22");
  } finally {
    await coordinator.close();
  }
});

test("Офисы · переключение СПб → Москва → СПб", async ({page}) => {
  await login(page, "05");
  await page.goto("/rooms");
  const rooms = page.locator("main");
  const checkRooms = async (local:string, remote:string) => {
    await expect(rooms).toContainText(local);
    await expect(rooms).not.toContainText(remote);
  };
  const moscowRoom = "Переговорная №3";
  await checkRooms(spbRoom,moscowRoom);
  await page.getByRole("button",{name:/Санкт-Петербург — сменить город/}).click();
  await page.getByRole("menuitem",{name:/Москва/}).click();
  const banner = page.getByText("Командировка: Москва.",{exact:true});
  await expect(banner).toBeVisible();
  await checkRooms(moscowRoom,spbRoom);
  await page.goto("/contacts");
  await expect(page.getByRole("heading",{name:"В командировке: офис Москва"})).toBeVisible();
  await expect(page.getByText("Участник 25",{exact:true}).first()).toBeVisible();
  await page.goto("/map");
  await expect(page.locator("#moscow-activities")).toBeVisible();
  await expect(page.locator("#spb-activities")).toHaveCount(0);
  await page.getByRole("button",{name:"Вернуться в Санкт-Петербург"}).click();
  await expect(banner).toHaveCount(0);
  await expect(page.locator("#spb-activities")).toBeVisible();
  await expect(page.locator("#moscow-activities")).toHaveCount(0);
  await page.goto("/rooms");
  await checkRooms(spbRoom,moscowRoom);
});
