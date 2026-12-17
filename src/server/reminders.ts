import "server-only";
import { and, eq, gt, isNull, lte, or, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { bookings, rooms } from "@/db/schema";
import { isReminderDue, REMINDER } from "@/domain/booking-rules";
import { formatRange, MINUTE } from "@/domain/time";
import { notify } from "./booking-service";
import { peopleByIds, sendReminderMail } from "./mailer";
import { getBookingById } from "./queries/bookings";

/** Напоминание за час до встречи: уведомление в хабе и письмо каждому участнику. */
export async function sendDueReminders(now: number): Promise<number> {
  const candidates = await db
    .select({
      id: bookings.id,
      startAt: bookings.startAt,
      endAt: bookings.endAt,
      status: bookings.status,
      createdAt: bookings.createdAt,
      reminderSentAt: bookings.reminderSentAt,
    })
    .from(bookings)
    .where(
      and(
        eq(bookings.status, "confirmed"),
        or(isNull(bookings.roomId), inArray(bookings.roomId, db.select({id:rooms.id}).from(rooms).where(eq(rooms.isActive,true)))),
        isNull(bookings.reminderSentAt),
        gt(bookings.startAt, now),
        lte(bookings.startAt, now + REMINDER.beforeMin * MINUTE),
      ),
    );

  let sent = 0;
  for (const row of candidates) {
    const subject = { start: row.startAt, end: row.endAt, status: row.status, createdAt: row.createdAt, reminderSentAt: row.reminderSentAt };
    if (!isReminderDue(subject, now)) continue;
    // Отмечаем до отправки и только если никто не успел раньше: параллельные запросы не продублируют письмо
    const claimed = await db
      .update(bookings)
      .set({ reminderSentAt: now })
      .where(and(eq(bookings.id, row.id), isNull(bookings.reminderSentAt)))
      .returning({ id: bookings.id });
    if (claimed.length === 0) continue;

    const booking = await getBookingById(row.id);
    if (!booking) continue;
    await db.transaction((tx) =>
      notify(
        tx,
        booking.participantIds,
        {
          kind: "reminder",
          title: `Через час: ${booking.title}`,
          body: `${formatRange(booking.start, booking.end)}${booking.requiresCheckin ? " · не забудьте отметиться «Я на месте»" : ""}`,
          href: `/my?booking=${booking.id}`,
        },
        now,
      ),
    );
    await sendReminderMail(booking, await peopleByIds(booking.participantIds));
    sent++;
  }
  return sent;
}
