import { SPB_ROOMS } from "@/domain/spb-floor";
import { moscowRoom } from "@/domain/moscow-floor";
import "server-only";
import { simultaneousRooms } from "@/domain/booking-rules";
import { and, eq, gt, inArray, lt, ne } from "drizzle-orm";
import type { Db } from "@/db/client";
import { bookingParticipants, bookings, departments, employees, notifications, rooms, type NewBooking, type NotificationKind } from "@/db/schema";
import type { Interval } from "@/domain/intervals";
import { moscowRoomCatalog } from "@/domain/moscow-floor";
import { formatDayLong, formatRange } from "@/domain/time";

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export interface ConflictInfo {
  id: string;
  title: string;
  start: number;
  end: number;
}

export async function findRoomConflicts(
  tx: Tx,
  roomId: string,
  interval: Interval,
  excludeId?: string,
): Promise<ConflictInfo[]> {
  const rows = await tx
    .select({ id: bookings.id, title: bookings.title, start: bookings.startAt, end: bookings.endAt })
    .from(bookings)
    .where(
      and(
        eq(bookings.roomId, roomId),
        eq(bookings.status, "confirmed"),
        lt(bookings.startAt, interval.end),
        gt(bookings.endAt, interval.start),
        ...(excludeId ? [ne(bookings.id, excludeId)] : []),
      ),
    );
  return rows;
}

export async function insertBooking(tx: Tx, booking: NewBooking & { id: string }, participantIds: string[]) {
  await tx.insert(bookings).values(booking);
  const unique = [...new Set([booking.organizerId, ...participantIds])];
  if (unique.length > 0) {
    await tx
      .insert(bookingParticipants)
      .values(unique.map((employeeId) => ({ bookingId: booking.id, employeeId })))
      .onConflictDoNothing();
  }
}

export async function notify(
  tx: Tx,
  employeeIds: string[],
  payload: { kind: NotificationKind; title: string; body: string; href?: string },
  now: number = Date.now(),
) {
  const unique = [...new Set(employeeIds)];
  if (unique.length === 0) return;
  await tx.insert(notifications).values(
    unique.map((employeeId) => ({
      id: crypto.randomUUID(),
      employeeId,
      kind: payload.kind,
      title: payload.title,
      body: payload.body,
      href: payload.href ?? null,
      createdAt: now,
      readAt: null,
    })),
  );
}

export function describeWhen(start: number, end: number): string {
  return `${formatDayLong(start)}, ${formatRange(start, end)}`;
}

export async function loadRoom(tx: Tx, roomId: string) {
  const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId)).limit(1);
  return room && (room.floorId === "m7" ? moscowRoom(room.id) : SPB_ROOMS.some(s => s.id === room.id && s.floorId === room.floorId)) ? {...moscowRoomCatalog(room),capacity:room.capacity} : null;
}

export async function existingEmployeeIds(tx: Tx, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const rows = await tx.select({ id: employees.id }).from(employees).where(inArray(employees.id, ids));
  return rows.map((r) => r.id);
}

export function conflictMessage(conflicts: ConflictInfo[]): string[] {
  return conflicts
    .slice(0, 3)
    .map((c) => `«${c.title}» — ${describeWhen(c.start, c.end)}`);
}

export async function roomLoad(tx: Tx, user: string, slot: Interval, exclude?: string) {
  const rows = await tx.select({ start: bookings.startAt, end: bookings.endAt }).from(bookings)
    .innerJoin(rooms, eq(rooms.id, bookings.roomId))
    .where(and(eq(rooms.isActive, true), eq(bookings.status, "confirmed"), eq(bookings.organizerId, user),
      lt(bookings.startAt, slot.end), gt(bookings.endAt, slot.start), exclude ? ne(bookings.id, exclude) : undefined));
  if (!rows.length) return 0;
  const [head] = await tx.select({id:departments.headId}).from(departments).where(and(eq(departments.id,"aho"),eq(departments.headId,user)));
  return head ? 0 : simultaneousRooms(rows, slot);
}
export const parallelRoomError = "На это время у вас уже есть переговорная. Отмените прежнюю бронь или выберите другое время.";
