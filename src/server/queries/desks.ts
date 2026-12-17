import "server-only";
import { and, asc, eq, gte, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { deskBookings, type DeskBooking } from "@/db/schema";
import { ACTIVE_DESK_STATUSES } from "@/domain/desks";
import type { DeskBookingDto } from "@/lib/types";
import { runMaintenance } from "../maintenance";

const toDto = (b: DeskBooking): DeskBookingDto => ({
  id: b.id,
  deskId: b.deskId,
  employeeId: b.employeeId,
  dateKey: b.dateKey,
  startMin: b.startMin, endMin: b.endMin,
  status: b.status,
  confirmedAt: b.confirmedAt,
  checkedInAt: b.checkedInAt,
});

/** Действующие брони мест на день: кто где сидит, кто ещё не подтвердил. */
export async function getDeskBookings(dateKey: string): Promise<DeskBookingDto[]> {
  await runMaintenance();
  const rows = await db
    .select()
    .from(deskBookings)
    .where(and(eq(deskBookings.dateKey, dateKey), inArray(deskBookings.status, [...ACTIVE_DESK_STATUSES])));
  return rows.map(toDto);
}

/** Мои ближайшие брони мест (с сегодняшнего дня). */
export async function getMyDeskBookings(userId: string, fromKey: string): Promise<DeskBookingDto[]> {
  await runMaintenance();
  const rows = await db
    .select()
    .from(deskBookings)
    .where(
      and(
        eq(deskBookings.employeeId, userId),
        gte(deskBookings.dateKey, fromKey),
        inArray(deskBookings.status, [...ACTIVE_DESK_STATUSES]),
      ),
    )
    .orderBy(asc(deskBookings.dateKey));
  return rows.map(toDto);
}
