import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { employees } from "@/db/schema";
import { importCalendar } from "@/server/calendar-import";

export const dynamic = "force-dynamic";

const MAX_BYTES = 1_000_000;

/**
 * Вебхук для почтового сервера: правило Exchange / Power Automate пересылает сюда
 * приглашения (text/calendar), и встречи появляются в хабе.
 * Авторизация: личный токен календаря сотрудника — заголовок Authorization: Bearer <token> или ?token=.
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const token = bearer ?? url.searchParams.get("token") ?? "";
  if (!/^[\w-]{16,64}$/.test(token)) return NextResponse.json({ error: "Нужен токен календаря" }, { status: 401 });
  const [user] = await db.select().from(employees).where(eq(employees.calendarToken, token)).limit(1);
  if (!user) return NextResponse.json({ error: "Неверный токен" }, { status: 401 });

  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BYTES) return NextResponse.json({ error: "Слишком большой файл" }, { status: 413 });
  const text = await request.text();
  if (text.length > MAX_BYTES || !/BEGIN:VEVENT/i.test(text)) {
    return NextResponse.json({ error: "Ожидается text/calendar с VEVENT" }, { status: 400 });
  }
  const results = await importCalendar(user, text);
  return NextResponse.json({ ok: true, results });
}
