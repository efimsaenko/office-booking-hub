import "server-only";
import { and, asc, eq, gt, inArray, lt, or, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { bookingParticipants, bookings, rooms, series, type Booking } from "@/db/schema";
import { canSeeAgenda } from "@/domain/booking-rules";
import type { Interval } from "@/domain/intervals";
import { describeRule } from "@/domain/recurrence";
import { roomStatus } from "@/domain/rooms";
import { atLocal, todayKey } from "@/domain/time";
import type { BookingDto, RoomStatusDto } from "@/lib/types";
import { runMaintenance } from "../maintenance";

async function hydrate(rows: Booking[]): Promise<BookingDto[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const seriesIds = [...new Set(rows.map((r) => r.seriesId).filter((id): id is string => Boolean(id)))];
  const [participantRows, seriesRows] = await Promise.all([
    db.select().from(bookingParticipants).where(inArray(bookingParticipants.bookingId, ids)),
    seriesIds.length > 0 ? db.select().from(series).where(inArray(series.id, seriesIds)) : Promise.resolve([]),
  ]);
  const participantsByBooking = new Map<string, string[]>();
  for (const p of participantRows) {
    participantsByBooking.set(p.bookingId, [...(participantsByBooking.get(p.bookingId) ?? []), p.employeeId]);
  }
  const ruleBySeries = new Map(seriesRows.map((s) => [s.id, describeRule(s.rule)]));
  return rows.map((r) => ({
    id: r.id,
    roomId: r.roomId,
    title: r.title,
    typeId: r.typeId,
    agenda: r.agenda,
    departmentId: r.departmentId,
    organizerId: r.organizerId,
    hostId: r.hostId,
    topicId: r.topicId,
    start: r.startAt,
    end: r.endAt,
    seriesId: r.seriesId,
    seriesLabel: r.seriesId ? (ruleBySeries.get(r.seriesId) ?? null) : null,
    status: r.status,
    requiresCheckin: r.requiresCheckin,
    checkedInAt: r.checkedInAt,
    participantIds: participantsByBooking.get(r.id) ?? [],
  }));
}

/** Общий список видят все, а повестку и заметку к записи — только участники встречи. */
function forViewer(list: BookingDto[], viewerId: string | null): BookingDto[] {
  return list.map((b) => (canSeeAgenda(b, viewerId) ? b : { ...b, agenda: "" }));
}

/** Подтверждённые брони, пересекающие интервал. viewerId: кто смотрит (null — экран у двери). */
export async function getBookingsBetween(
  range: Interval,
  viewerId: string | null,
  options: { roomIds?: string[]; typeIds?: Booking["typeId"][] } = {},
): Promise<BookingDto[]> {
  await runMaintenance();
  const conditions = [
    or(isNull(bookings.roomId), inArray(bookings.roomId, db.select({ id: rooms.id }).from(rooms).where(eq(rooms.isActive, true)))),
    eq(bookings.status, "confirmed"),
    lt(bookings.startAt, range.end),
    gt(bookings.endAt, range.start),
    ...(options.roomIds ? [inArray(bookings.roomId, options.roomIds)] : []),
    // планерки на две недели вперёд — фильтр в SQL, а не в памяти: на загруженном офисе это в разы меньше строк
    ...(options.typeIds ? [inArray(bookings.typeId, options.typeIds)] : []),
  ];
  const rows = await db.select().from(bookings).where(and(...conditions)).orderBy(asc(bookings.startAt));
  return forViewer(await hydrate(rows), viewerId);
}

export async function getBookingsForDay(dateKey: string, viewerId: string | null): Promise<BookingDto[]> {
  return getBookingsBetween({ start: atLocal(dateKey, 0), end: atLocal(dateKey, 24 * 60) }, viewerId);
}

export async function getBookingById(id: string): Promise<BookingDto | null> {
  const rows = await db.select().from(bookings).where(eq(bookings.id, id)).limit(1);
  const [dto] = await hydrate(rows);
  return dto ?? null;
}

/** Встречи сотрудника: организатор, участник или специалист. Включая отменённые — для истории. */
export async function getUserBookings(userId: string, range: Interval): Promise<BookingDto[]> {
  await runMaintenance();
  const asParticipant = db
    .select({ id: bookingParticipants.bookingId })
    .from(bookingParticipants)
    .where(eq(bookingParticipants.employeeId, userId));
  const rows = await db
    .select()
    .from(bookings)
    .where(
      and(
        lt(bookings.startAt, range.end),
        gt(bookings.endAt, range.start),
        or(isNull(bookings.roomId), inArray(bookings.roomId,db.select({id:rooms.id}).from(rooms).where(eq(rooms.isActive,true)))),
        or(eq(bookings.organizerId, userId), eq(bookings.hostId, userId), inArray(bookings.id, asParticipant)),
      ),
    )
    .orderBy(asc(bookings.startAt));
  return hydrate(rows);
}

/** Занятость людей (для подбора общего времени и записи к специалисту). */
export async function getPeopleBusy(employeeIds: string[], range: Interval): Promise<Map<string, Interval[]>> {
  const busy = new Map<string, Interval[]>(employeeIds.map((id) => [id, []]));
  if (employeeIds.length === 0) return busy;
  const rows = await db
    .select({
      employeeId: bookingParticipants.employeeId,
      start: bookings.startAt,
      end: bookings.endAt,
    })
    .from(bookingParticipants)
    .innerJoin(bookings, eq(bookings.id, bookingParticipants.bookingId))
    .where(
      and(
        inArray(bookingParticipants.employeeId, employeeIds),
        eq(bookings.status, "confirmed"),
        lt(bookings.startAt, range.end),
        gt(bookings.endAt, range.start),
      ),
    );
  for (const row of rows) {
    busy.set(row.employeeId, [...(busy.get(row.employeeId) ?? []), { start: row.start, end: row.end }]);
  }
  return busy;
}

/** Статус всех переговорок прямо сейчас — для карты, киоска и «свободно сейчас». */
export async function getRoomStatuses(now: number = Date.now()): Promise<RoomStatusDto[]> {
  const day = todayKey(now);
  const list = await getBookingsBetween({ start: atLocal(day, 0), end: atLocal(day, 24 * 60) }, null);
  const byRoom = new Map<string, BookingDto[]>();
  for (const b of list) {
    if (!b.roomId) continue;
    byRoom.set(b.roomId, [...(byRoom.get(b.roomId) ?? []), b]);
  }
  const roomIds = await db.query.rooms.findMany({ where: eq(rooms.isActive, true), columns: { id: true } });
  return roomIds.map(({ id }) => {
    const status = roomStatus(byRoom.get(id) ?? [], now);
    return { roomId: id, ...status };
  });
}
