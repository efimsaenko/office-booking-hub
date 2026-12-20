import { expect, test, type Page } from "@playwright/test";
import { DatabaseSync } from "node:sqlite";
import { addDaysKey, atLocal, todayKey } from "../src/domain/time";

async function login(page: Page, id: string) {
  await page.goto("/login");
  await page.locator('form:has(input[value="e-demo' + id + '"]) button').first().click();
  await expect(page).not.toHaveURL(/\/login/);
}

test("Доступ к выгрузкам и точность статусов", async ({page}) => {
  await login(page, "22");
  expect((await page.request.get("/api/admin/export")).status()).toBe(403);
  await login(page, "05");
  expect((await page.request.get("/api/admin/export?kind=activities")).status()).toBe(403);
  await login(page, "14");
  await page.goto("/admin");
  const url = await page.getByText("Выгрузить CSV").getAttribute("href");
  expect(url).toContain("office=spb");
  const report = await page.request.get(url!);
  expect(report.ok()).toBeTruthy();
  const csv = await report.text();
  expect(csv).toContain("Статус брони;Подтверждение на месте");
  expect(csv).toContain("Подтверждена;");
  expect(csv).not.toContain("состоялась");
  const activities = await page.request.get("/api/admin/export?kind=activities");
  expect(await activities.text()).toContain("Запись;Посещение");
});

test("Два профиля занимают последнее место и победитель отменяет запись", async ({page, browser}) => {
  const other = await browser.newPage();
  const db = new DatabaseSync("data/e2e.db");
  const today = todayKey(Date.now());
  const date = addDaysKey(today, 2);
  const start = atLocal(date, 1080);
  const id = "qa-six";
  const activity = {title:"Практикум", office:"spb", host:"Инструктор", location:"Студия",
    coordinator:"Координатор", description:"Вводная встреча", level:"Начальный", equipment:"Вода",
    capacity:6, hours:120, date, time:"18:00", repeat:"once", visibleFrom:today, visibleTo:date};
  const count = () => db.prepare("SELECT count(*) AS n FROM activity_signups WHERE activity_id=? AND start_at=?").get(id,start)?.n;
  try {
    db.prepare("INSERT INTO activity_types VALUES (?,?)").run(id, JSON.stringify(activity));
    for (const n of ["01","02","03","04","06"]) {
      db.prepare("INSERT INTO activity_signups(activity_id,start_at,employee_id) VALUES (?,?,?)").run(id,start,"e-demo"+n);
    }
    expect(count()).toBe(5);
    const pages = [page, other];
    await Promise.all(pages.map(async (p,i) => {
      await login(p, i ? "15" : "22");
      await p.goto("/activities");
      await p.getByRole("button",{name:"Подробнее: Практикум"}).click();
      await expect(p.getByRole("dialog")).toContainText("Свободно 1 из 6");
    }));
    await Promise.all(pages.map(p => p.getByRole("dialog").getByRole("button",{name:"Записаться",exact:true}).click()));
    await expect.poll(count).toBe(6);
    for (const p of pages) await expect(p.getByRole("dialog")).toContainText("Свободно 0 из 6");
    const winner = db.prepare("SELECT employee_id FROM activity_signups WHERE activity_id=? AND employee_id IN ('e-demo15','e-demo22')").all(id);
    expect(winner).toHaveLength(1);
    const p = winner[0].employee_id === "e-demo15" ? other : page;
    await p.goto("/calendar");
    await p.getByRole("link",{name:"Мои активности"}).click();
    const card = p.locator("#activities").getByText("Практикум",{exact:false}).first().locator("../..");
    await expect(card).toContainText("Вы записаны");
    await expect(card).toContainText("Санкт-Петербург");
    await card.getByRole("button",{name:"Отменить запись"}).click();
    await expect.poll(count).toBe(5);
    await expect(p.locator("#activities")).not.toContainText("Практикум");
  } finally {
    await other.close();
    db.prepare("DELETE FROM activity_signups WHERE activity_id=?").run(id);
    db.prepare("DELETE FROM activity_types WHERE id=?").run(id);
    db.close();
  }
});

test("Снимки интерфейса для README", async ({page}) => {
  test.skip(process.env.DOCS_SCREENSHOTS !== "1", "Запускается при обновлении документации");
  await page.setViewportSize({width:1440,height:940});
  await login(page,"22");
  for (const section of ["today","map","activities","admin"]) {
    if (section==="admin") await login(page,"14");
    await page.goto(section==="today"?"/":"/"+section);
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    if(section==="map") await expect(page.locator('[id^="map-room-"]').first()).toBeVisible();
    await page.screenshot({path:"docs/images/"+section+".png",animations:"disabled"});
  }
});
