"use server";

import { and, eq, gt, lt, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { deskInvites, officeRequests as requests, bookings, bookingParticipants, deskBookings } from "@/db/schema";
import { addDaysKey, atLocal, DAY, formatDayShort, formatRange, isDateKey, todayKey, weekdayOf } from "@/domain/time";
import { validateBookingTime } from "@/domain/booking-rules";
import { ACTIVE_DESK_STATUSES } from "@/domain/desks";
import { expandWeekly } from "@/domain/recurrence";
import { spbPlace } from "@/domain/spb-floor";
import { requireUser } from "../session";
import { getOfficeData } from "../queries/office";
import { getBookingsForDay } from "../queries/bookings";
import { getDeskBookings } from "../queries/desks";
import { notify, loadRoom } from "../booking-service";

export async function scheduleAction(date: string, room: string) {
  const user = await requireUser();
  if (!isDateKey(date) || date < todayKey() || date > addDaysKey(todayKey(), 60)) return [];
  return (await getBookingsForDay(date, user.id)).filter(b => b.roomId && (b.roomId === room || b.organizerId === user.id))
    .map(b => ({ id: b.id, start: b.start, end: b.end, title: b.title, here: b.roomId === room,
      mine: b.organizerId === user.id, member: b.participantIds.includes(user.id) }));
}

export async function joinAction(id: string) {
  const user = await requireUser();
  return db.transaction(async tx => {
    const [b] = await tx.select().from(bookings).where(eq(bookings.id, id));
    if (!b?.roomId || b.status !== "confirmed" || b.endAt <= Date.now()) return "Встреча уже недоступна";
    const members = await tx.select().from(bookingParticipants).where(eq(bookingParticipants.bookingId, id));
    if (b.organizerId === user.id || members.some(m => m.employeeId === user.id)) return "Вы уже участвуете";
    const room = await loadRoom(tx, b.roomId);
    if (!room?.isActive || members.length >= room.capacity) return "В комнате нет свободных мест";
    const [existing] = await tx.select().from(requests).where(and(eq(requests.author, user.id), eq(requests.resource, id), eq(requests.kind, "join")));
    if (existing) return existing.status === "declined" ? "Организатор отклонил запрос" : "Запрос уже отправлен";
    const [created] = await tx.insert(requests).values({ id: crypto.randomUUID(), kind: "join", resource: id, author: user.id,
      owner: b.organizerId, detail: b.title, start: b.startAt, end: b.endAt, createdAt: Date.now() }).onConflictDoNothing().returning({id:requests.id});
    if (!created) return "Запрос уже отправлен";
    await notify(tx, [b.organizerId], { kind: "info", title: "Запрос на участие · " + b.title,
      body: user.fullName + " хочет присоединиться. Ответьте в разделе «Мои встречи».", href: "/my" });
    revalidatePath("/", "layout");
    return "Запрос отправлен организатору";
  });
}

export async function respondAction(id: string, approve: boolean) {
  const user = await requireUser();
  if (typeof approve !== "boolean") return "Некорректный ответ";
  const result = await db.transaction(async tx => {
    const [r] = await tx.select().from(requests).where(and(eq(requests.id, id), eq(requests.owner, user.id), eq(requests.kind, "join"), eq(requests.status, "open")));
    if (!r) return "Запрос уже обработан";
    const [b] = await tx.select().from(bookings).where(eq(bookings.id, r.resource));
    if (!b?.roomId || b.organizerId !== user.id || b.status !== "confirmed" || b.endAt <= Date.now()) return "Встреча недоступна";
    if (approve) {
      const room = await loadRoom(tx, b.roomId);
      const members = await tx.select().from(bookingParticipants).where(eq(bookingParticipants.bookingId, b.id));
      if (!room?.isActive || members.length >= room.capacity) return "Все места заняты";
      await tx.insert(bookingParticipants).values({ bookingId: b.id, employeeId: r.author }).onConflictDoNothing();
    }
    await tx.update(requests).set({ status: approve ? "approved" : "declined" }).where(eq(requests.id, id));
    await notify(tx, [r.author], { kind: "info", title: approve ? "Вас добавили на встречу" : "Запрос отклонён",
      body: b.title, href: approve ? "/my?booking=" + b.id : "/my" });
    return approve ? "Участник добавлен" : "Запрос отклонён";
  });
  revalidatePath("/", "layout");
  return result;
}

const massageSchema = z.object({ id: z.string(), date: z.string().refine(isDateKey), from: z.number().int().min(480),
  to: z.number().int().max(1260), count: z.number().int().min(1).max(20) });
export async function massageAction(raw: unknown) {
  const user = await requireUser();
  const data = massageSchema.safeParse(raw);
  if (!data.success || spbPlace(data.data.id)?.kind !== "massage") return { error: "Проверьте объект, дату и время" };
  const { id, date, from, to, count } = data.data;
  if (count > 1 && weekdayOf(date) > 5) return { error: "Для серии выберите первый рабочий день" };
  const slots = expandWeekly({ start: atLocal(date, from), end: atLocal(date, to) }, { weekdays: [1,2,3,4,5], count });
  const now = Date.now();
  const error = await db.transaction(async tx => {
    for (const slot of slots) {
      const violation = validateBookingTime(slot, now)[0];
      if (violation) return violation.message;
      const [busy] = await tx.select().from(requests).where(and(eq(requests.resource, id), eq(requests.kind, "massage"),
        eq(requests.status, "open"), lt(requests.start, slot.end), gt(requests.end, slot.start)));
      if (busy) return formatDayShort(slot.start) + " · тренажёр занят. Записи не созданы.";
    }
    await tx.insert(requests).values(slots.map(slot => ({ id: crypto.randomUUID(), kind: "massage" as const, resource: id,
      owner: user.id, author: user.id, detail: "Массажный тренажёр", ...slot, createdAt: now })));
    return null;
  });
  if (error) return { error };
  revalidatePath("/", "layout");
  return { message: "Тренажёр забронирован · записей " + slots.length };
}
export async function cancelMassageAction(id: string) {
  const user = await requireUser();
  await db.update(requests).set({ status: "cancelled" }).where(and(eq(requests.kind, "massage"), eq(requests.author, user.id), eq(requests.id, id)));
  revalidatePath("/", "layout");
}
export async function deskScheduleAction(date: string) {
  await requireUser();
  if (!isDateKey(date) || atLocal(date,0) > Date.now() + 15 * DAY || date < todayKey()) return [];
  return (await getDeskBookings(date)).map(({ deskId, startMin, endMin, employeeId }) => ({ deskId, startMin, endMin, employeeId }));
}
export async function inviteDeskAction(bookingId: string, colleague: string) {
  const user = await requireUser();
  const office = await getOfficeData();
  if (user.id === colleague || !office.people.some(p => p.id === colleague)) return "Выберите коллегу";
  return db.transaction(async tx => {
    const [b] = await tx.select().from(deskBookings).where(and(eq(deskBookings.id, bookingId), eq(deskBookings.employeeId, user.id), inArray(deskBookings.status, [...ACTIVE_DESK_STATUSES])));
    const d = b && office.desks.find(d => d.id === b.deskId);
    if (!d || atLocal(b.dateKey, b.endMin) <= Date.now()) return "Бронь завершена";
    const taken = await tx.select().from(deskBookings).where(and(eq(deskBookings.dateKey,b.dateKey), inArray(deskBookings.status,[...ACTIVE_DESK_STATUSES]),
      lt(deskBookings.startMin,b.endMin),gt(deskBookings.endMin,b.startMin)));
    if (taken.some(t => t.employeeId === colleague)) return "У коллеги уже есть место на это время";
    const distance = (p: typeof d) => Math.hypot(p.x - d.x, p.y - d.y);
    const neighbor = office.desks.filter(p => p.isActive && p.floorId === d.floorId && p.zone === d.zone && !taken.some(t => t.deskId === p.id))
      .sort((a,b) => distance(a) - distance(b))[0];
    if (!neighbor) return "Рядом нет свободных мест";
    const recent = await tx.select().from(deskInvites).where(and(eq(deskInvites.sender,user.id),gt(deskInvites.created,Date.now()-60000)));
    if (recent.length>=5) return "Не более пяти приглашений в минуту";
    const [saved]=await tx.insert(deskInvites).values({booking:bookingId,recipient:colleague,sender:user.id,created:Date.now()}).onConflictDoNothing().returning();
    if (!saved) return "Приглашение уже отправлено";
    await notify(tx, [colleague], { kind: "invite", title: user.fullName + " приглашает сесть рядом",
      body: formatDayShort(atLocal(b.dateKey,0)) + " · " + formatRange(atLocal(b.dateKey,b.startMin),atLocal(b.dateKey,b.endMin)) + " · место " + neighbor.label + ". Подтвердите бронь самостоятельно.",
      href: "/desks?desk=" + neighbor.id + "&date=" + b.dateKey + "&from=" + b.startMin + "&to=" + b.endMin });
    return "Приглашение отправлено · место " + neighbor.label;
  });
}
