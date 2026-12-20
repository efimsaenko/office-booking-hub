import { test, expect, type Page } from "@playwright/test";
import { DatabaseSync } from "node:sqlite";

async function login(page:Page, id:string) {
  await page.goto("/login");
  await page.locator('form:has(input[value="e-demo'+id+'"]) button').first().click();
  await expect(page).not.toHaveURL(/\/login/);
}

test("Координатор освобождает одно место за два часа до занятия", async ({ page }) => {
  const db = new DatabaseSync("data/e2e.db");
  const start = Date.now()+7200000;
  const reason = "Перенос поездки";
  try {
    const insert = db.prepare("INSERT INTO activity_signups(activity_id,start_at,employee_id) VALUES ('spb-yoga',?,?)");
    for (const id of ["e-demo22","e-demo05"]) insert.run(start,id);
    await login(page,"14");
    await page.goto("/activities#manage");
    const form = page.locator('form:has(input[value="'+start+'"]):has(input[value="e-demo22"])');
    await form.getByLabel("Причина снятия").fill(reason);
    await form.getByText("Снять запись").click();
    await expect.poll(()=>db.prepare("SELECT count(*) n FROM activity_signups WHERE start_at=?").get(start)?.n).toBe(1);
    expect(db.prepare("SELECT employee_id FROM activity_signups WHERE start_at=?").get(start)?.employee_id).toBe("e-demo05");
    expect(db.prepare("SELECT reason FROM activity_log WHERE start=? AND actor='e-demo14' AND subject='e-demo22' AND action='remove'").all(start)).toEqual([{reason}]);
    expect(db.prepare("SELECT count(*) n FROM notifications WHERE employee_id='e-demo22' AND body LIKE ?").get("%"+reason+"%")?.n).toBe(1);
  } finally {
    db.prepare("DELETE FROM activity_signups WHERE start_at=?").run(start);
    db.close();
  }
});

test("Карта → одна заявка → исполнитель → закрытие", async ({page,browser}) => {
  const db = new DatabaseSync("data/e2e.db",{readOnly:true});
  const other = await browser.newPage();
  try {
    await Promise.all([login(page,"22"),login(other,"15")]);
    const pages = [page,other];
    await Promise.all(pages.map(async p => {
      await p.goto("/map?focus=printer:pr-f3");
      await p.locator('#printer-pr-f3:visible').getByText("Сообщить о проблеме").click();
    }));
    await Promise.all(pages.map(p=>p.getByRole("menuitem",{name:"Нет бумаги"}).click()));
    const query=db.prepare("SELECT id,owner,status FROM office_requests WHERE kind='printer' AND resource='pr-f3'");
    await expect.poll(()=>query.all().length).toBe(1);
    const ticket=query.get()!;
    expect(ticket.owner).toBe("e-demo14");
    await login(page,"14");
    await page.goto("/office");
    await expect(page.locator("#tickets")).toContainText(String(ticket.id).slice(0,6));
    await page.locator("#printer-pr-f3").getByText("Исправлено").click();
    await expect(page.locator("#tickets")).toContainText("Закрыта");
    expect(query.all()).toEqual([{...ticket,status:"resolved"}]);
  } finally {
    db.close();
    await other.close();
  }
});
test("После отзыва роли нельзя назначить смену или получить CSV", async ({page})=>{
  const db=new DatabaseSync("data/e2e.db");
  try {
    await login(page,"05");
    await page.goto("/desks");
    await expect(page.getByText("Назначить смену команде")).toBeVisible();
    db.prepare("UPDATE employees SET app_role='employee' WHERE id='e-demo05'").run();
    await page.reload();
    await expect(page.getByText("Назначить смену команде")).toHaveCount(0);
    expect((await page.request.get("/api/admin/export")).status()).toBe(403);
  } finally {
    db.prepare("UPDATE employees SET app_role='manager' WHERE id='e-demo05'").run();
    db.close();
  }
});

test("Комната доступна в поиске, на карте, в расписании и отчёте", async ({page})=>{
  await login(page,"14");
  const name="Переговорная большая (левая)";
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder(/Кого или что ищем/).fill(name);
  await page.getByRole("option").filter({hasText:name}).first().click();
  await expect(page).toHaveURL(/map.*spb-7-meeting-1/);
  await expect(page.locator("#map-room-spb-7-meeting-1").first()).toBeVisible();
  await page.goto("/rooms");
  await expect(page.locator("body")).toContainText(name);
  expect(await (await page.request.get("/api/admin/export?office=spb")).text()).toContain(name);
});

test("Входящий календарь сохраняет UID при переносе и отмене", async ({request})=>{
  const db=new DatabaseSync("data/e2e.db",{readOnly:true});
  const token=db.prepare("SELECT calendar_token FROM employees WHERE id='e-demo22'").get()?.calendar_token;
  db.close();
  const url="/api/integrations/calendar/inbound";
  expect((await request.post(url)).status()).toBe(401);
  const day=new Date(Date.now()+4*86400000);
  while (day.getUTCDay()===0 || day.getUTCDay()===6) day.setUTCDate(day.getUTCDate()+1);
  const date=day.toISOString().slice(0,10).replaceAll("-","");
  const uid=crypto.randomUUID()+"@example.invalid";
  let saved="";
  for(const [status,time] of [["created","1000"],["updated","1100"],["cancelled","1100"]]){
    const data=["BEGIN:VCALENDAR","VERSION:2.0",status==="cancelled"?"METHOD:CANCEL":"METHOD:REQUEST",
      "BEGIN:VEVENT","UID:"+uid,"SUMMARY:Проверка календаря","DTSTART:"+date+"T"+time+"00Z",
      "DTEND:"+date+"T"+time.slice(0,2)+"3000Z","END:VEVENT","END:VCALENDAR"].join("\r\n");
    const result=await request.post(url,{headers:{authorization:"Bearer "+token,"Content-Type":"text/calendar"},data});
    const entry=(await result.json()).results[0];
    expect(entry.status,entry.message).toBe(status);
    if(!saved) saved=entry.bookingId;
    expect(entry.bookingId).toBe(saved);
  }
});
