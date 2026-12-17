import "server-only";
import { and, eq, gt, isNull, lte, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { bookings, deskBookings, desks, notifications, employees, rooms, floors } from "@/db/schema";
import { CHECKIN } from "@/domain/booking-rules";
import { confirmWindow, isDeskConfirmationOverdue } from "@/domain/desks";
import { addDaysKey, atLocal, formatDayShort, formatTime, MINUTE, DAY, todayKey } from "@/domain/time";

const dayLabel = (dateKey: string) => formatDayShort(atLocal(dateKey, 12 * 60));
import { sendDueReminders } from "./reminders";

const THROTTLE_MS = 20_000;
let lastRun = 0;

/**
 * «Ленивый крон»: вызывается при чтении расписания, не чаще раза в 20 секунд.
 * Освобождает неявки, рассылает напоминания за час до встреч и следит за бронью мест.
 */
export async function runMaintenance(now: number = Date.now()): Promise<void> {
  if (now - lastRun < THROTTLE_MS) return;
  lastRun = now;
  await releaseNoShows(now);
  await sendDueReminders(now);
  await processDeskBookings(now);
  await releaseDesks(now);
}

/** Брони, на которые никто не пришёл (нет отметки через 10 минут после начала), освобождаются,
    а организатор получает уведомление. */
async function releaseNoShows(now: number): Promise<number> {

  const deadline = now - CHECKIN.graceAfterMin * MINUTE;
  const stale = await db
    .select({ id: bookings.id, title: bookings.title, organizerId: bookings.organizerId, startAt: bookings.startAt })
    .from(bookings)
    .where(
      and(
        eq(bookings.status, "confirmed"),
        eq(bookings.requiresCheckin, true),
        inArray(bookings.roomId, db.select({id:rooms.id}).from(rooms).where(eq(rooms.isActive,true))),
        isNull(bookings.checkedInAt),
        lte(bookings.startAt, deadline),
        gt(bookings.endAt, now - DAY),
      ),
    );
  if (stale.length === 0) return 0;

  for (const booking of stale) {
    const [updated] = await db.update(bookings).set({ status: "released" }).where(and(eq(bookings.id, booking.id), eq(bookings.status,"confirmed"), isNull(bookings.checkedInAt))).returning();
    if (!updated) continue;
    const room = updated.roomId && await db.query.rooms.findFirst({where:eq(rooms.id,updated.roomId)});
    if (room) await alertManager(room.floorId, room.name, booking.organizerId, booking.startAt, now);
    await db.insert(notifications).values({
      id: crypto.randomUUID(),
      employeeId: booking.organizerId,
      kind: "released",
      title: "Переговорка освобождена",
      body: `«${booking.title}» в ${formatTime(booking.startAt)}: никто не отметился за ${CHECKIN.graceAfterMin} минут, комната снова доступна коллегам.`,
      href: "/my",
      createdAt: now,
      readAt: null,
    });
  }
  return stale.length;
}

/** Места в опенспейсе: накануне вечером просим подтвердить, что человек придёт,
    а не подтвердивших к 10:00 освобождаем — место нужно коллегам и командированным. */
async function processDeskBookings(now: number): Promise<void> {
  const today = todayKey(now);
  const pending = await db
    .select({ id: deskBookings.id, deskId: deskBookings.deskId, employeeId: deskBookings.employeeId, dateKey: deskBookings.dateKey, status: deskBookings.status, confirmRequestedAt: deskBookings.confirmRequestedAt })
    .from(deskBookings)
    .where(and(eq(deskBookings.status, "booked"), lte(deskBookings.dateKey, addDaysKey(today, 4))));
  if (pending.length === 0) return;
  const labels = new Map((await db.select({ id: desks.id, label: desks.label }).from(desks)).map((d) => [d.id, d.label]));

  for (const booking of pending) {
    const label = labels.get(booking.deskId) ?? "";
    if (isDeskConfirmationOverdue(booking, now)) {
      const [updated] = await db.update(deskBookings).set({ status: "released" }).where(and(eq(deskBookings.id, booking.id), eq(deskBookings.status,"booked"))).returning();
      if (!updated) continue;
      const desk = await db.query.desks.findFirst({where:eq(desks.id,booking.deskId)});
      if (desk && booking.dateKey === today) await alertManager(desk.floorId, desk.label, booking.employeeId, atLocal(today,updated.startMin), now);
      await db.insert(notifications).values({
        id: crypto.randomUUID(),
        employeeId: booking.employeeId,
        kind: "released",
        title: `Место ${label} освобождено`,
        body: `Бронь на ${dayLabel(booking.dateKey)} не подтвердили до 10:00 — место отдали коллегам. Если вы в офисе, займите свободное по QR на столе.`,
        href: `/desks?date=${booking.dateKey}`,
        createdAt: now,
        readAt: null,
      });
      continue;
    }
    if (booking.confirmRequestedAt === null && now >= confirmWindow(booking.dateKey).opensAt) {
      await db.update(deskBookings).set({ confirmRequestedAt: now }).where(eq(deskBookings.id, booking.id));
      await db.insert(notifications).values({
        id: crypto.randomUUID(),
        employeeId: booking.employeeId,
        kind: "reminder",
        title: `Подтвердите место ${label} на ${dayLabel(booking.dateKey)}`,
        body: "Нажмите «Приду» до 10:00 — иначе место освободится для коллег.",
        href: `/desks?date=${booking.dateKey}`,
        createdAt: now,
        readAt: null,
      });
    }
  }
}

async function alertManager(floorId: string, label: string, employee: string, start: number, now: number) {
  const office = await db.query.floors.findFirst({where:eq(floors.id,floorId)});
  const person = await db.query.employees.findFirst({where:eq(employees.id, employee)});
  const managers = await db.select({ id: employees.id }).from(employees).innerJoin(floors,eq(floors.id,employees.floorId))
    .where(and(eq(floors.officeId,office?.officeId ?? "spb"),eq(employees.appRole,"admin")));
  if (managers.length) await db.insert(notifications).values(managers.map(m => ({
    id: crypto.randomUUID(), employeeId: m.id, kind: "released" as const, title: "Нет отметки · " + label,
    body: (person?.fullName ?? "Сотрудник") + " · " + formatDayShort(start) + " в " + formatTime(start) + ". Бронь освобождена автоматически.",
    href: "/admin", createdAt: now,
  })));
}
async function releaseDesks(now: number) {
  const day = todayKey(now);
  const rows = await db.select().from(deskBookings).where(and(eq(deskBookings.status,"confirmed"), eq(deskBookings.dateKey,day),isNull(deskBookings.checkedInAt)));
  for (const row of rows) {
    const start = atLocal(day, row.startMin);
    if (now < Math.max(start,row.createdAt) + 15 * MINUTE) continue;
    const [changed] = await db.update(deskBookings).set({status:"released"}).where(and(eq(deskBookings.id,row.id),eq(deskBookings.status,"confirmed"),isNull(deskBookings.checkedInAt))).returning();
    if (!changed) continue;
    const desk = await db.query.desks.findFirst({where:eq(desks.id,row.deskId)});
    if (desk) await alertManager(desk.floorId, desk.label, row.employeeId, start, now);
    await db.insert(notifications).values({id:crypto.randomUUID(),employeeId:row.employeeId,kind:"released",title:"Место освобождено · " + desk?.label,
      body:"За 15 минут не было отметки по QR. Если вы в офисе, выберите свободное место.",href:"/desks",createdAt:now});
  }
}
