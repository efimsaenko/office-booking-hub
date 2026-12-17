import "server-only";
import { getOfficeData } from "./office";
import { and, count, gte, inArray, isNotNull, lt } from "drizzle-orm";
import { db } from "@/db/client";
import { bookingParticipants, bookings } from "@/db/schema";
import { computeAnalytics, type Analytics } from "@/domain/analytics";
import { addDaysKey, atLocal, todayKey } from "@/domain/time";

export interface AnalyticsReport {
  analytics: Analytics;
  startKey: string;
  endKey: string;
}

/** Аналитика за последние N полных дней (сегодня не включаем — день ещё идёт). */
export async function getAnalyticsReport(officeId: string, days = 14, now: number = Date.now()): Promise<AnalyticsReport> {
  const today = todayKey(now);
  const startKey = addDaysKey(today, -days);
  const endKey = addDaysKey(today, -1);
  const rows = await db
    .select({
      id: bookings.id,
      roomId: bookings.roomId,
      start: bookings.startAt,
      end: bookings.endAt,
      status: bookings.status,
      typeId: bookings.typeId,
    })
    .from(bookings)
    .where(and(isNotNull(bookings.roomId), gte(bookings.startAt, atLocal(startKey, 0)), lt(bookings.startAt, atLocal(today, 0))));

  const ids = rows.map((r) => r.id);
  const counts = ids.length
    ? await db
        .select({ bookingId: bookingParticipants.bookingId, n: count() })
        .from(bookingParticipants)
        .where(inArray(bookingParticipants.bookingId, ids))
        .groupBy(bookingParticipants.bookingId)
    : [];
  const attendeesById = new Map(counts.map((c) => [c.bookingId, c.n]));
  const roomRows=(await getOfficeData()).rooms.filter(r=>r.officeId===officeId && r.isActive);
  const officeRoomIds = new Set(roomRows.map((r) => r.id));

  const analytics = computeAnalytics(
    rows.filter((r) => r.roomId && officeRoomIds.has(r.roomId)).map((r) => ({
      roomId: r.roomId ?? "",
      start: r.start,
      end: r.end,
      status: r.status,
      typeId: r.typeId,
      attendees: attendeesById.get(r.id) ?? 1,
    })),
    roomRows,
    { startKey, endKey },
  );
  return { analytics, startKey, endKey };
}
