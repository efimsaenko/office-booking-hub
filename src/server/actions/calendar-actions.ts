"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { emailOutbox } from "@/db/schema";
import type { ActionResult } from "@/lib/types";
import { importCalendar, type ImportResult } from "../calendar-import";
import { getCurrentUser } from "../session";
import { firstIssue } from "./schemas";

const MAX_ICS_BYTES = 1_000_000;

const importSchema = z.object({
  text: z
    .string()
    .min(20, "Файл пустой")
    .max(MAX_ICS_BYTES, "Файл слишком большой")
    .refine((t) => /BEGIN:VCALENDAR|BEGIN:VEVENT/i.test(t), "Это не файл календаря (.ics)"),
});

/** Импорт приглашения из Outlook / Яндекс / Google: встречи появляются в базе хаба, участникам уходят письма. */
export async function importIcsAction(raw: unknown): Promise<ActionResult<ImportResult[]>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Войдите, чтобы импортировать встречи" };
  const parsed = importSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const results = await importCalendar(user, parsed.data.text);
  if (results.length === 0) return { ok: false, error: "В файле не нашлось встреч с датой и временем" };
  revalidatePath("/", "layout");
  const done = results.filter((r) => r.status !== "skipped").length;
  return { ok: true, data: results, message: `Обработано встреч: ${done} из ${results.length}` };
}

const mailIdSchema = z.object({ id: z.string().min(1).max(64) });

export async function markMailReadAction(raw: unknown): Promise<void> {
  const user = await getCurrentUser();
  const parsed = mailIdSchema.safeParse(raw);
  if (!user || !parsed.success) return;
  await db
    .update(emailOutbox)
    .set({ readAt: Date.now() })
    .where(and(eq(emailOutbox.id, parsed.data.id), eq(emailOutbox.toEmail, user.email)));
  revalidatePath("/", "layout");
}
