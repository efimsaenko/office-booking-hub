"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { meetingFeedback } from "@/db/schema";
import { canSeeAgenda } from "@/domain/booking-rules";
import { DURATION_VERDICTS, isFeedbackDue } from "@/domain/feedback";
import type { ActionResult } from "@/lib/types";
import { getBookingById } from "../queries/bookings";
import { getCurrentUser } from "../session";

const feedbackSchema = z.object({
  bookingId: z.string().min(1).max(64),
  useful: z.boolean(),
  duration: z.enum(DURATION_VERDICTS),
});

/** Ответ на опрос после встречи. Повторный ответ заменяет прежний. */
export async function submitFeedbackAction(raw: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Войдите, чтобы оценить встречу" };
  const parsed = feedbackSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Некорректный ответ" };
  const booking = await getBookingById(parsed.data.bookingId);
  if (!booking) return { ok: false, error: "Встреча не найдена" };
  if (!canSeeAgenda(booking, user.id)) return { ok: false, error: "Оценить встречу может только её участник" };
  const now = Date.now();
  if (!isFeedbackDue(booking, now)) return { ok: false, error: "Эту встречу уже нельзя оценить" };

  const answer = { useful: parsed.data.useful, duration: parsed.data.duration, createdAt: now };
  await db
    .insert(meetingFeedback)
    .values({ bookingId: booking.id, employeeId: user.id, ...answer })
    .onConflictDoUpdate({ target: [meetingFeedback.bookingId, meetingFeedback.employeeId], set: answer });
  revalidatePath("/");
  return { ok: true, data: undefined, message: "Спасибо! Ответ попадёт в подсказки по длительности встреч" };
}
