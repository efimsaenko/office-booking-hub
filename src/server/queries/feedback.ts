import "server-only";
import { and, eq, gte, inArray } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db/client";
import { bookings, meetingFeedback } from "@/db/schema";
import { FEEDBACK, isFeedbackDue, summarizeFeedback, type TypeFeedback } from "@/domain/feedback";
import { DAY, MINUTE } from "@/domain/time";
import type { BookingDto } from "@/lib/types";
import { getUserBookings } from "./bookings";

const PENDING_LIMIT = 2;

/** Сводка опроса по типам встреч за последние N дней — для «Аналитики» и подсказок в диалоге брони. */
export const getFeedbackSummary = cache(async (days: number = 30, now: number = Date.now()): Promise<TypeFeedback[]> => {
  const rows = await db
    .select({
      typeId: bookings.typeId,
      startAt: bookings.startAt,
      endAt: bookings.endAt,
      useful: meetingFeedback.useful,
      duration: meetingFeedback.duration,
    })
    .from(meetingFeedback)
    .innerJoin(bookings, eq(bookings.id, meetingFeedback.bookingId))
    .where(gte(bookings.endAt, now - days * DAY));
  return summarizeFeedback(
    rows.map((r) => ({ typeId: r.typeId, minutes: Math.round((r.endAt - r.startAt) / MINUTE), useful: r.useful, duration: r.duration })),
  );
});

/** Недавние встречи сотрудника, которые он ещё не оценил (не больше двух — без опросной усталости). */
export async function getPendingFeedback(userId: string, now: number = Date.now()): Promise<BookingDto[]> {
  const recent = (await getUserBookings(userId, { start: now - FEEDBACK.askWithinDays * DAY, end: now })).filter((b) =>
    isFeedbackDue(b, now),
  );
  if (recent.length === 0) return [];
  const answered = await db
    .select({ bookingId: meetingFeedback.bookingId })
    .from(meetingFeedback)
    .where(
      and(
        eq(meetingFeedback.employeeId, userId),
        inArray(
          meetingFeedback.bookingId,
          recent.map((b) => b.id),
        ),
      ),
    );
  const done = new Set(answered.map((a) => a.bookingId));
  return recent
    .filter((b) => !done.has(b.id))
    .sort((a, b) => b.end - a.end)
    .slice(0, PENDING_LIMIT);
}
