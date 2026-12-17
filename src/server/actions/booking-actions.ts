"use server";

import { and, eq, gte } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { bookings, series, officeRequests } from "@/db/schema";
import { BOOKING_RULES, canCheckIn, validateBookingTime } from "@/domain/booking-rules";
import { meetingType } from "@/domain/catalog";
import { expandWeekly } from "@/domain/recurrence";
import { atLocal, formatTime, minutesOfDay, MINUTE } from "@/domain/time";
import type { Employee } from "@/db/schema";
import type { ActionResult, BookingDto } from "@/lib/types";
import {
  roomLoad, parallelRoomError,
  conflictMessage,
  describeWhen,
  existingEmployeeIds,
  findRoomConflicts,
  insertBooking,
  loadRoom,
  notify,
} from "../booking-service";
import { peopleByIds, sendBookingMail } from "../mailer";
import { getBookingById } from "../queries/bookings";
import { getCurrentUser, isAdmin } from "../session";
import {
  bookingIdSchema,
  cancelBookingSchema,
  createBookingSchema,
  extendBookingSchema,
  firstIssue,
  quickBookSchema,
} from "./schemas";

const NOT_SIGNED_IN = { ok: false as const, error: "Войдите, чтобы бронировать" };

function refresh() {
  revalidatePath("/", "layout");
}

export async function createBookingAction(raw: unknown): Promise<ActionResult<{ id: string; count: number }>> {
  const user = await getCurrentUser();
  if (!user) return NOT_SIGNED_IN;
  const parsed = createBookingSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const input = parsed.data;
  const now = Date.now();

  const first = { start: atLocal(input.dateKey, input.startMin), end: atLocal(input.dateKey, input.endMin) };
  const occurrences = input.recurrence ? expandWeekly(first, input.recurrence) : [first];
  for (const occ of occurrences) {
    const [violation] = validateBookingTime(occ, now);
    if (violation) return { ok: false, error: violation.message };
  }

  const result = await db.transaction(async (tx) => {
    const participantIds = await existingEmployeeIds(tx, input.participantIds.filter((id) => id !== user.id));
    const attendees = participantIds.length + 1;
    const room = input.roomId ? await loadRoom(tx, input.roomId) : null;
    if (input.roomId && (!room || !room.isActive)) return { ok: false as const, error: "Переговорка недоступна" };
    if (room && attendees > room.capacity) {
      return {
        ok: false as const,
        error: `В «${room.name}» ${room.capacity} мест, а участников ${attendees}. Выберите комнату побольше.`,
      };
    }
    if (room) {
      for (const occ of occurrences) {
        const load = await roomLoad(tx, user.id, occ);
        if (load >= 1) return { ok: false as const, error: parallelRoomError };
        const conflicts = await findRoomConflicts(tx, room.id, occ);
        if (conflicts.length > 0) {
          return {
            ok: false as const,
            error: `«${room.name}» уже занята в это время`,
            details: conflictMessage(conflicts),
          };
        }
      }
    }

    const seriesId = input.recurrence ? crypto.randomUUID() : null;
    if (seriesId && input.recurrence) {
      await tx.insert(series).values({ id: seriesId, rule: input.recurrence, createdAt: now });
    }
    const ids: string[] = [];
    for (const occ of occurrences) {
      const id = crypto.randomUUID();
      const startsNow = occ.start <= now + 5 * MINUTE;
      ids.push(id);
      await insertBooking(
        tx,
        {
          id,
          roomId: room?.id ?? null,
          title: input.title,
          typeId: input.typeId,
          agenda: input.agenda,
          departmentId: input.departmentId ?? user.departmentId,
          organizerId: user.id,
          startAt: occ.start,
          endAt: occ.end,
          seriesId,
          status: "confirmed",
          requiresCheckin: Boolean(room),
          checkedInAt: startsNow && room ? now : null,
          source: input.source,
          createdAt: now,
        },
        participantIds,
      );
    }
    const where = room ? `«${room.name}»` : "без переговорки";
    await notify(tx, participantIds, {
      kind: "invite",
      title: `Приглашение: ${input.title}`,
      body: `${user.fullName} · ${meetingType(input.typeId).label} · ${describeWhen(first.start, first.end)} · ${where}${occurrences.length > 1 ? ` · серия из ${occurrences.length}` : ""}`,
      href: `/my?booking=${ids[0]}`,
    });
    refresh();
    return {
      ok: true as const,
      data: { id: ids[0], count: occurrences.length },
      message: (occurrences.length > 1
          ? `Создана серия из ${occurrences.length} встреч в ${where}`
          : `Забронировано: ${where}, ${describeWhen(first.start, first.end)}`),
    };
  });

  // Письма с приглашением (.ics) — встреча попадает в календари участников
  if (result.ok) {
    const saved = await getBookingById(result.data.id);
    const [actor] = await peopleByIds([user.id]);
    if (saved && actor) {
      const rule = input.recurrence ?? null;
      const others = await peopleByIds(saved.participantIds.filter((id) => id !== user.id));
      await sendBookingMail({ booking: saved, kind: "invite", recipients: others, actor, rule });
      await sendBookingMail({ booking: saved, kind: "confirm", recipients: [actor], actor, rule });
    }
  }
  return result;
}

type Owned =
  | { error: { ok: false; error: string } }
  | { user: Employee; booking: BookingDto; canManage: boolean };

async function loadOwned(id: string): Promise<Owned> {
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN };
  const booking = await getBookingById(id);
  if (!booking) return { error: { ok: false, error: "Встреча не найдена" } };
  const canManage = booking.organizerId === user.id || booking.hostId === user.id || isAdmin(user);
  return { user, booking, canManage };
}

export async function cancelBookingAction(raw: unknown): Promise<ActionResult<{ count: number }>> {
  const parsed = cancelBookingSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const loaded = await loadOwned(parsed.data.id);
  if ("error" in loaded) return loaded.error;
  const { user, booking, canManage } = loaded;
  if (!canManage) return { ok: false, error: "Отменить встречу может только организатор" };
  if (booking.status !== "confirmed") return { ok: false, error: "Встреча уже отменена" };

  const count = await db.transaction(async (tx) => {
    const target =
      parsed.data.scope === "series" && booking.seriesId
        ? and(eq(bookings.seriesId, booking.seriesId), gte(bookings.startAt, booking.start), eq(bookings.status, "confirmed"))
        : and(eq(bookings.id, booking.id),eq(bookings.status,"confirmed"));
    const updated = await tx.update(bookings).set({ status: "cancelled" }).where(target).returning({ id: bookings.id });
    for (const item of updated) await tx.update(officeRequests).set({status:"cancelled"}).where(and(eq(officeRequests.kind,"join"),eq(officeRequests.resource,item.id),eq(officeRequests.status,"open")));
    if (!updated.length) return 0;
    await notify(
      tx,
      booking.participantIds.filter((id) => id !== user.id),
      {
        kind: "cancel",
        title: `Отменено: ${booking.title}`,
        body: `${user.fullName} отменил(а) ${updated.length > 1 ? `серию (${updated.length} встреч)` : "встречу"} · ${describeWhen(booking.start, booking.end)}`,
        href: "/my",
      },
    );
    return updated.length;
  });
  if (!count) return {ok:false,error:"Бронь уже отменена"};
  const [actor] = await peopleByIds([user.id]);
  if (actor) {
    const [seriesRow] = booking.seriesId
      ? await db.select().from(series).where(eq(series.id, booking.seriesId)).limit(1)
      : [];
    await sendBookingMail({
      booking,
      kind: "cancel",
      recipients: await peopleByIds(booking.participantIds),
      actor,
      rule: seriesRow?.rule ?? null,
      occurrenceOnly: parsed.data.scope !== "series",
    });
  }
  refresh();
  return { ok: true, data: { count }, message: count > 1 ? `Отменено встреч: ${count}` : "Встреча отменена" };
}

export async function checkInAction(raw: unknown): Promise<ActionResult> {
  const parsed = bookingIdSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const loaded = await loadOwned(parsed.data.id);
  if ("error" in loaded) return loaded.error;
  const { user, booking, canManage } = loaded;
  const isParticipant = booking.participantIds.includes(user.id);
  if (!canManage && !isParticipant) return { ok: false, error: "Отметиться может участник встречи" };
  const now = Date.now();
  if (!canCheckIn(booking, now)) {
    return { ok: false, error: "Отметка доступна за 10 минут до начала и до конца встречи" };
  }
  await db.update(bookings).set({ checkedInAt: now }).where(eq(bookings.id, booking.id));
  refresh();
  return { ok: true, data: undefined, message: "Вы отметились — переговорка закреплена за встречей" };
}

export async function extendBookingAction(raw: unknown): Promise<ActionResult<{ end: number }>> {
  const parsed = extendBookingSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const loaded = await loadOwned(parsed.data.id);
  if ("error" in loaded) return loaded.error;
  const { booking, canManage } = loaded;
  if (!canManage) return { ok: false, error: "Продлить встречу может только организатор" };
  const end = booking.end + parsed.data.minutes * MINUTE;
  if (minutesOfDay(end) > BOOKING_RULES.dayEndMin || minutesOfDay(end) < minutesOfDay(booking.start)) {
    return { ok: false, error: "Переговорки работают до 21:00" };
  }
  if ((end - booking.start) / MINUTE > BOOKING_RULES.maxDurationMin) {
    return { ok: false, error: "Встреча не может быть длиннее 4 часов" };
  }
  return db.transaction(async (tx) => {
    if (booking.roomId) {
      if (await roomLoad(tx, booking.organizerId, { start: booking.end, end }, booking.id) >= 1) return { ok: false as const, error: parallelRoomError };
      const conflicts = await findRoomConflicts(tx, booking.roomId, { start: booking.end, end }, booking.id);
      if (conflicts.length > 0) {
        return { ok: false as const, error: "Сразу после вас комнату уже забронировали", details: conflictMessage(conflicts) };
      }
    }
    await tx.update(bookings).set({ endAt: end }).where(eq(bookings.id, booking.id));
    refresh();
    return { ok: true as const, data: { end }, message: `Продлено до ${formatTime(end)}` };
  });
}

export async function endNowAction(raw: unknown): Promise<ActionResult> {
  const parsed = bookingIdSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const loaded = await loadOwned(parsed.data.id);
  if ("error" in loaded) return loaded.error;
  const { booking, canManage } = loaded;
  const now = Date.now();
  if (!canManage) return { ok: false, error: "Завершить встречу может только организатор" };
  if (now <= booking.start || now >= booking.end) return { ok: false, error: "Встреча сейчас не идёт" };
  await db.update(bookings).set({ endAt: now }).where(eq(bookings.id, booking.id));
  refresh();
  return { ok: true, data: undefined, message: "Встреча завершена, комната свободна" };
}

const QUICK_STEP = 5 * MINUTE;

/** «Занять сейчас»: с карты, киоска или главной. Организатор сразу считается пришедшим. */
export async function quickBookAction(raw: unknown): Promise<ActionResult<{ id: string; end: number }>> {
  const user = await getCurrentUser();
  if (!user) return NOT_SIGNED_IN;
  const parsed = quickBookSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const now = Date.now();
  const start = Math.floor(now / QUICK_STEP) * QUICK_STEP;
  const end = start + parsed.data.minutes * MINUTE;
  const [violation] = validateBookingTime({ start, end }, start, { ...BOOKING_RULES, stepMin: 5, minDurationMin: 5 });
  if (violation) return { ok: false, error: violation.message };

  return db.transaction(async (tx) => {
    const room = await loadRoom(tx, parsed.data.roomId);
    if (!room || !room.isActive) return { ok: false as const, error: "Переговорка недоступна" };
    const load = await roomLoad(tx, user.id, { start, end });
    if (load >= 1) return { ok: false as const, error: parallelRoomError };
    const conflicts = await findRoomConflicts(tx, room.id, { start, end });
    if (conflicts.length > 0) {
      const nextStart = Math.min(...conflicts.map((c) => c.start));
      const message =
        nextStart > now
          ? `«${room.name}» свободна только до ${formatTime(nextStart)} — выберите время короче`
          : `«${room.name}» сейчас занята`;
      return { ok: false as const, error: message, details: conflictMessage(conflicts) };
    }
    const id = crypto.randomUUID();
    await insertBooking(
      tx,
      {
        id,
        roomId: room.id,
        title: parsed.data.title || (parsed.data.source === "kiosk" ? "Занято с планшета" : "Быстрая встреча"),
        typeId: "sync",
        agenda: "",
        departmentId: user.departmentId,
        organizerId: user.id,
        startAt: start,
        endAt: end,
        seriesId: null,
        status: "confirmed",
        requiresCheckin: true,
        checkedInAt: now,
        source: parsed.data.source,
        createdAt: now,
      },
      [],
    );
    refresh();
    return { ok: true as const, data: { id, end }, message: `«${room.name}» ваша до ${formatTime(end)}` };
  });
}
