"use server";

import { allowsShift } from "@/domain/team-shifts";
import { and, eq, gt, lt, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { deskBookings } from "@/db/schema";
import { notify } from "../booking-service";
import { ACTIVE_DESK_STATUSES, canCheckInDesk, canConfirmDesk, confirmWindow, initialDeskStatus, validateDeskDate } from "@/domain/desks";
import { atLocal, minutesOfDay, formatDayShort, formatTime, isDateKey, todayKey } from "@/domain/time";
import type { ActionResult } from "@/lib/types";
import { getOfficeData } from "../queries/office";
import { getCurrentUser, isAdmin } from "../session";

const bookSchema = z.object({ employeeId: z.string().max(80).optional(), deskId: z.string().min(1).max(64), dateKey: z.string().refine(isDateKey), startMin: z.number().int().min(480).max(1245).multipleOf(15).default(480), endMin: z.number().int().min(495).max(1260).multipleOf(15).default(1260) });
const bookingSchema = z.object({ bookingId: z.string().min(1).max(64) });
const deskSchema = z.object({ deskId: z.string().min(1).max(64) });
const ACTIVE = [...ACTIVE_DESK_STATUSES];

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function activeOn(tx: Tx, dateKey: string, where: { deskId?: string; employeeId?: string }, start = 480, end = 1260) {
  return tx
    .select()
    .from(deskBookings)
    .where(
      and(
        eq(deskBookings.dateKey, dateKey), lt(deskBookings.startMin, end), gt(deskBookings.endMin, start),
        inArray(deskBookings.status, ACTIVE),
        ...(where.deskId ? [eq(deskBookings.deskId, where.deskId)] : []),
        ...(where.employeeId ? [eq(deskBookings.employeeId, where.employeeId)] : []),
      ),
    )
    .limit(1);
}

/** Бронь места на день: одно место на человека и один человек на место. */
export async function bookDeskAction(raw: unknown): Promise<ActionResult<{ id: string; status: string }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Войдите, чтобы забронировать место" };
  const parsed = bookSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Некорректное место или дата" };
  const { deskId, dateKey, startMin, endMin } = parsed.data;
  const now = Date.now();
  if (endMin <= startMin || atLocal(dateKey, endMin) <= now) return { ok: false, error: "Выберите незавершённый интервал с окончанием позже начала" };
  const invalid = validateDeskDate(dateKey, now);
  if (invalid) return { ok: false, error: invalid };
  const office = await getOfficeData();
  const recipient = parsed.data.employeeId ?? user.id;
  const person=office.people.find(p=>p.id===recipient);
  if (!person) return { ok: false, error: "Сотрудник не найден" };
  const desk = office.desks.find((d) => d.id === deskId && d.isActive);
  if (!desk) return { ok: false, error: "Место не найдено или закрыто" };

  if (recipient !== user.id && !office.departments.some(team => allowsShift(user, team, person, desk))) {
    return { ok: false, error: "Назначайте смены только сотрудникам своего отдела на местах этого отдела" };
  }
  const id = crypto.randomUUID();
  const status = initialDeskStatus(dateKey, now);
  const conflict = await db.transaction(async (tx) => {
    const [taken] = await activeOn(tx, dateKey, { deskId }, startMin, endMin);
    if (taken) return taken.employeeId === recipient ? "Уже назначено место "+desk.label : "Место на это время уже заняли";
    const [mine] = await activeOn(tx, dateKey, { employeeId: recipient }, startMin, endMin);
    if (mine) {
      const other = office.desks.find((d) => d.id === mine.deskId);
      return `Уже забронировано место ${other?.label ?? mine.deskId} · ${formatTime(atLocal(dateKey,mine.startMin))}–${formatTime(atLocal(dateKey,mine.endMin))}`;
    }
    await tx.insert(deskBookings).values({
      id,
      deskId,
      employeeId: recipient,
      dateKey, startMin, endMin,
      status,
      createdAt: now,
      confirmedAt: status === "confirmed" ? now : null,
      checkedInAt: null,
      confirmRequestedAt: null,
    });
    if(recipient!==user.id) await notify(tx,[recipient],{kind:"info",title:"Вам назначена смена · "+desk.label,body:user.fullName+" · "+dateKey+" · "+formatTime(atLocal(dateKey,startMin))+"–"+formatTime(atLocal(dateKey,endMin)),href:"/desks?desk="+deskId+"&date="+dateKey});
    return null;
  });
  if (conflict) return { ok: false, error: conflict };
  revalidatePath("/", "layout");
  const opens = confirmWindow(dateKey).opensAt;
  return {
    ok: true,
    data: { id, status },
    message: recipient!==user.id ? "Смена назначена · "+person.fullName+" · "+desk.label :
      status === "confirmed"
        ? `Место ${desk.label} ваше на ${formatDayShort(confirmWindow(dateKey).deadline)}. На месте отсканируйте QR на столе`
        : `Место ${desk.label} забронировано. Подтвердите, что придёте: с ${formatDayShort(opens)}, ${formatTime(opens)} до 10:00 в день брони`,
  };
}

async function loadMine(bookingId: string, userId: string, allowAdmin: boolean) {
  const [booking] = await db.select().from(deskBookings).where(eq(deskBookings.id, bookingId)).limit(1);
  if (!booking) return { error: "Бронь не найдена" } as const;
  if (booking.employeeId !== userId && !allowAdmin) return { error: "Это бронь другого сотрудника" } as const;
  return { booking } as const;
}

/** «Точно приду»: без подтверждения к 10:00 место освобождается. */
export async function confirmDeskAction(raw: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Войдите, чтобы подтвердить" };
  const parsed = bookingSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Некорректная бронь" };
  const found = await loadMine(parsed.data.bookingId, user.id, false);
  if ("error" in found) return { ok: false, error: found.error ?? "Бронь не найдена" };
  const now = Date.now();
  if (!canConfirmDesk(found.booking, now)) {
    return { ok: false, error: found.booking.status === "booked" ? "Подтвердить можно с 18:00 накануне до 10:00" : "Бронь уже подтверждена" };
  }
  const changed = await db.update(deskBookings).set({ status: "confirmed", confirmedAt: now }).where(and(eq(deskBookings.id, found.booking.id), eq(deskBookings.status, "booked"))).returning();
  if (!changed.length) return { ok: false, error: "Статус изменился. Обновите список мест." };
  revalidatePath("/", "layout");
  return { ok: true, data: undefined, message: "Спасибо! Место ждёт вас" };
}

export async function cancelDeskAction(raw: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Войдите, чтобы отменить" };
  const parsed = bookingSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Некорректная бронь" };
  const found = await loadMine(parsed.data.bookingId, user.id, isAdmin(user));
  if ("error" in found) return { ok: false, error: found.error ?? "Бронь не найдена" };
  await db.update(deskBookings).set({ status: "cancelled" }).where(eq(deskBookings.id, found.booking.id));
  revalidatePath("/", "layout");
  return { ok: true, data: undefined, message: "Бронь отменена — место свободно для коллег" };
}

/** QR на столе: своя бронь — отметка «Я на месте», свободное место — занять на сегодня. */
export async function checkInDeskAction(raw: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Войдите, чтобы отметиться" };
  const parsed = deskSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Некорректное место" };
  const now = Date.now();
  const today = todayKey(now);
  const minute = minutesOfDay(now);
  if (minute < 480 || minute >= 1260) return { ok: false, error: "QR доступен с 08:00 до 21:00" };
  const office = await getOfficeData();
  const desk = office.desks.find((d) => d.id === parsed.data.deskId && d.isActive);
  if (!desk) return { ok: false, error: "Место не найдено или закрыто" };

  const outcome = await db.transaction(async (tx) => {
    const [current] = await activeOn(tx, today, { deskId: desk.id }, minute, minute + 1);
    if (current && current.employeeId !== user.id) return { error: "Место сегодня занято другим сотрудником" };
    if (current) {
      if (current.status === "checked_in") return { message: "Вы уже отметились — хорошего дня!" };
      if (!canCheckInDesk(current, now)) return { error: "Отметиться можно только в день брони" };
      await tx
        .update(deskBookings)
        .set({ status: "checked_in", checkedInAt: now, confirmedAt: current.confirmedAt ?? now })
        .where(eq(deskBookings.id, current.id));
      return { message: `Отметили: вы на месте ${desk.label}` };
    }
    const [later] = await activeOn(tx, today, { deskId: desk.id }, minute, 1260);
    if (later) return { error: "На сегодня есть следующая бронь. Выберите интервал в рабочих местах." };
    const invalid = validateDeskDate(today, now);
    if (invalid) return { error: invalid };
    const [mine] = await activeOn(tx, today, { employeeId: user.id }, minute, 1260);
    if (mine) return { error: `У вас сегодня другое место: ${office.desks.find((d) => d.id === mine.deskId)?.label ?? ""}` };
    await tx.insert(deskBookings).values({
      id: crypto.randomUUID(),
      deskId: desk.id,
      employeeId: user.id,
      dateKey: today, startMin: minute, endMin: 1260,
      status: "checked_in",
      createdAt: now,
      confirmedAt: now,
      checkedInAt: now,
      confirmRequestedAt: null,
    });
    return { message: `Место ${desk.label} ваше до конца дня` };
  });
  if ("error" in outcome) return { ok: false, error: outcome.error ?? "Не получилось отметиться" };
  revalidatePath("/", "layout");
  return { ok: true, data: undefined, message: outcome.message };
}
