"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { employees, serviceTopics } from "@/db/schema";
import { findCommonSlots, specialistSlots } from "@/domain/availability";
import { suggestRooms, type RoomCandidate } from "@/domain/rooms";
import { atLocal, formatTime, localDateKey } from "@/domain/time";
import type { Interval } from "@/domain/intervals";
import type { ActionResult } from "@/lib/types";
import { describeWhen, insertBooking, notify } from "../booking-service";
import { peopleByIds, sendBookingMail } from "../mailer";
import { getBookingById, getBookingsBetween, getPeopleBusy } from "../queries/bookings";
import { getOfficeHours } from "../queries/directory";
import { getOfficeData, getOfficeScope } from "../queries/office";
import { getCurrentUser } from "../session";
import { appointmentSchema, findTimeSchema, firstIssue, suggestRoomsSchema } from "./schemas";

export interface RoomOption {
  roomId: string;
  name: string;
  floorLevel: number;
  capacity: number;
  reasons: string[];
}

export interface TimeOption extends Interval {
  room: RoomOption | null;
}

/** Переговорки одного города: в командировке подбираем комнаты офиса, где вы сейчас. */
async function roomCandidates(officeId: string): Promise<(RoomCandidate & { floorLevel: number })[]> {
  const { rooms } = await getOfficeData();
  return rooms
    .filter((r) => r.isActive && r.officeId === officeId)
    .map((r) => ({
      id: r.id,
      name: r.name,
      capacity: r.capacity,
      equipment: r.equipment,
      floor: r.floorLevel,
      floorLevel: r.floorLevel,
      x: r.rect.x + r.rect.w / 2,
      y: r.rect.y + r.rect.h / 2,
    }));
}

async function busyByRoom(range: Interval): Promise<Record<string, Interval[]>> {
  const list = await getBookingsBetween(range, null);
  return list.reduce<Record<string, Interval[]>>((acc, b) => {
    if (!b.roomId) return acc;
    return { ...acc, [b.roomId]: [...(acc[b.roomId] ?? []), { start: b.start, end: b.end }] };
  }, {});
}

function toOption(s: { room: RoomCandidate & { floorLevel: number }; reasons: string[] }): RoomOption {
  return { roomId: s.room.id, name: s.room.name, floorLevel: s.room.floorLevel, capacity: s.room.capacity, reasons: s.reasons };
}

/** Подбор переговорки под время, число участников и оборудование. */
export async function suggestRoomsAction(raw: unknown): Promise<ActionResult<RoomOption[]>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Войдите, чтобы бронировать" };
  const parsed = suggestRoomsSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { dateKey, startMin, endMin, attendees, equipment, nearEmployeeId } = parsed.data;
  const interval = { start: atLocal(dateKey, startMin), end: atLocal(dateKey, endMin) };
  const scope = await getOfficeScope(user.floorId);
  const [candidates, busy, office] = await Promise.all([
    roomCandidates(scope.activeOfficeId),
    busyByRoom(interval),
    getOfficeData(),
  ]);
  const anchor = office.people.find((p) => p.id === (nearEmployeeId ?? user.id));
  const level = office.floors.find((f) => f.id === anchor?.floorId)?.level;
  const near = anchor && level ? { floor: level, x: anchor.deskX, y: anchor.deskY } : undefined;
  const result = suggestRooms(candidates, busy, { attendees, equipment, interval, near });
  return { ok: true, data: result.slice(0, 5).map(toOption) };
}

/** «Найти время»: когда свободны все участники, и какая комната подойдёт. */
export async function findTimeAction(raw: unknown): Promise<ActionResult<TimeOption[]>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Войдите, чтобы бронировать" };
  const parsed = findTimeSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { dateKey, durationMin, equipment } = parsed.data;
  const people = [...new Set([user.id, ...parsed.data.participantIds])];
  const window = { start: atLocal(dateKey, 9 * 60), end: atLocal(dateKey, 19 * 60) };
  const scope = await getOfficeScope(user.floorId);
  const [busyMap, candidates, roomBusy, office] = await Promise.all([
    getPeopleBusy(people, window),
    roomCandidates(scope.activeOfficeId),
    busyByRoom(window),
    getOfficeData(),
  ]);
  const slots = findCommonSlots({
    busyByPerson: [...busyMap.values()],
    window,
    durationMin,
    now: Date.now(),
    limit: 6,
  });
  const me = office.people.find((p) => p.id === user.id);
  const level = office.floors.find((f) => f.id === me?.floorId)?.level;
  const near = me && level ? { floor: level, x: me.deskX, y: me.deskY } : undefined;
  const options = slots.map((slot) => {
    const [best] = suggestRooms(candidates, roomBusy, { attendees: people.length, equipment, interval: slot, near });
    return { ...slot, room: best ? toOption(best) : null };
  });
  return { ok: true, data: options };
}

export interface SlotOption extends Interval {
  isFree: boolean;
}

/** Свободные слоты специалиста на день. */
export async function specialistSlotsAction(raw: unknown): Promise<ActionResult<SlotOption[]>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Войдите, чтобы записаться" };
  const parsed = findTimeSchema.pick({ dateKey: true }).extend({ hostId: appointmentSchema.shape.hostId }).safeParse(raw);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { hostId, dateKey } = parsed.data;
  const hours = await getOfficeHours(hostId);
  const window = { start: atLocal(dateKey, 0), end: atLocal(dateKey, 24 * 60) };
  const busy = (await getPeopleBusy([hostId], window)).get(hostId) ?? [];
  return { ok: true, data: specialistSlots({ dateKey, hours, busy, now: Date.now() }) };
}

/** Запись к специалисту (HR, IT, бухгалтер…): слот из часов приёма + комната рядом с ним. */
export async function bookAppointmentAction(raw: unknown): Promise<ActionResult<{ id: string; roomName: string | null }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Войдите, чтобы записаться" };
  const parsed = appointmentSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { hostId, topicId, start, note } = parsed.data;
  if (hostId === user.id) return { ok: false, error: "Нельзя записаться к самому себе" };

  const [host] = await db.select().from(employees).where(eq(employees.id, hostId)).limit(1);
  if (!host) return { ok: false, error: "Специалист не найден" };
  const topic = topicId
    ? (await db.select().from(serviceTopics).where(eq(serviceTopics.id, topicId)).limit(1))[0]
    : undefined;

  const dateKey = localDateKey(start);
  const hours = await getOfficeHours(hostId);
  const dayWindow = { start: atLocal(dateKey, 0), end: atLocal(dateKey, 24 * 60) };
  const busy = (await getPeopleBusy([hostId], dayWindow)).get(hostId) ?? [];
  const slot = specialistSlots({ dateKey, hours, busy, now: Date.now() }).find((s) => s.start === start);
  if (!slot) return { ok: false, error: "В это время специалист не принимает" };
  if (!slot.isFree) return { ok: false, error: "Этот слот уже заняли — выберите другой" };

  const office = await getOfficeData();
  const hostFloor = office.floors.find((f) => f.id === host.floorId);
  const level = hostFloor?.level ?? 0;
  const [candidates, roomBusy] = await Promise.all([roomCandidates(hostFloor?.officeId ?? "spb"), busyByRoom(slot)]);
  const [best] = suggestRooms(candidates, roomBusy, {
    attendees: 2,
    interval: slot,
    near: { floor: level, x: host.deskX, y: host.deskY },
  });

  const now = Date.now();
  const id = crypto.randomUUID();
  const title = `Консультация: ${topic?.title ?? "встреча со специалистом"}`;
  await db.transaction(async (tx) => {
    await insertBooking(
      tx,
      {
        id,
        roomId: best?.room.id ?? null,
        title,
        typeId: "consultation",
        agenda: note || topic?.description || "",
        departmentId: host.departmentId,
        organizerId: user.id,
        hostId,
        topicId: topic?.id ?? null,
        startAt: slot.start,
        endAt: slot.end,
        seriesId: null,
        status: "confirmed",
        requiresCheckin: false,
        checkedInAt: null,
        source: "appointment",
        createdAt: now,
      },
      [hostId],
    );
    await notify(tx, [hostId], {
      kind: "booked",
      title: `Новая запись: ${user.fullName}`,
      body: `${topic?.title ?? "Консультация"} · ${describeWhen(slot.start, slot.end)}${best ? ` · «${best.room.name}»` : ""}${note ? ` · «${note.slice(0, 80)}»` : ""}`,
      href: "/my",
    });
  });
  const saved = await getBookingById(id);
  const [actor] = await peopleByIds([user.id]);
  if (saved && actor) {
    await sendBookingMail({ booking: saved, kind: "invite", recipients: await peopleByIds([hostId]), actor });
    await sendBookingMail({ booking: saved, kind: "confirm", recipients: [actor], actor });
  }
  revalidatePath("/", "layout");
  return {
    ok: true,
    data: { id, roomName: best?.room.name ?? null },
    message: `Запись подтверждена: ${host.fullName}, ${formatTime(slot.start)}${best ? ` · «${best.room.name}»` : ""}`,
  };
}
