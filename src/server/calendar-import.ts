import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { bookingParticipants, bookings, type Employee } from "@/db/schema";
import { BOOKING_RULES, validateBookingTime } from "@/domain/booking-rules";
import { parseIcs, type ParsedEvent } from "@/domain/ics-parse";
import { normalizeSearch } from "@/domain/text";
import type { OfficeData, PersonDto, RoomDto } from "@/lib/types";
import { roomLoad, parallelRoomError, describeWhen, findRoomConflicts, insertBooking, notify } from "./booking-service";
import { peopleByIds, sendBookingMail } from "./mailer";
import { ROOM_MAIL_DOMAIN } from "./origin";
import { getBookingById } from "./queries/bookings";
import { getOfficeData } from "./queries/office";

/* Встречи из Outlook / Exchange / Яндекс-календаря → бронь в базе хаба.
   Источники: загрузка .ics на странице «Календарь» и вебхук почтового сервера. */

export interface ImportResult {
  uid: string;
  title: string;
  status: "created" | "updated" | "cancelled" | "skipped";
  message: string;
  bookingId?: string;
}

const MAX_EVENTS = 50;

function matchRoom(event: ParsedEvent, rooms: RoomDto[]): RoomDto | null {
  const mailbox = event.attendeeEmails.find((e) => e.endsWith(`@${ROOM_MAIL_DOMAIN}`));
  if (mailbox) {
    const byMailbox = rooms.find((r) => r.id === mailbox.split("@")[0]);
    if (byMailbox) return byMailbox;
  }
  const location = normalizeSearch(event.location);
  if (!location) return null;
  return [...rooms].sort((a, b) => b.name.length - a.name.length).find((r) => location.includes(normalizeSearch(r.name))) ?? null;
}

export async function importCalendar(user: Employee, icsText: string, now: number = Date.now()): Promise<ImportResult[]> {
  const events = parseIcs(icsText).slice(0, MAX_EVENTS);
  const office = await getOfficeData();
  const byEmail = new Map(office.people.map((p) => [p.email.toLowerCase(), p]));
  const results: ImportResult[] = [];
  for (const event of events) {
    results.push(await importOne(user, event, office, byEmail, now));
  }
  return results;
}

async function importOne(
  user: Employee,
  event: ParsedEvent,
  office: OfficeData,
  byEmail: Map<string, PersonDto>,
  now: number,
): Promise<ImportResult> {
  const base = { uid: event.uid, title: event.title };
  const actor = office.people.find((p) => p.id === user.id);
  if (!actor) return { ...base, status: "skipped", message: "Сотрудник не найден" };
  if (!event.uid) return { ...base, status: "skipped", message: "В приглашении нет UID — такую встречу нельзя надёжно обновлять" };
  // В хаб встречу заносит её организатор: иначе любой участник мог бы забронировать комнату
  // от имени другого сотрудника (ORGANIZER в файле подделывается одной строкой)
  const icsOrganizer = event.organizerEmail ? byEmail.get(event.organizerEmail) : undefined;
  if (icsOrganizer && icsOrganizer.id !== user.id) {
    return { ...base, status: "skipped", message: `Встречу заносит в хаб организатор — ${icsOrganizer.fullName}` };
  }
  const attendees = event.attendeeEmails.map((e) => byEmail.get(e)).filter((p) => p !== undefined);

  const [existingRow] = await db.select({ id: bookings.id }).from(bookings).where(eq(bookings.externalUid, event.uid)).limit(1);
  const existing = existingRow ? await getBookingById(existingRow.id) : null;
  if (existing && existing.organizerId !== user.id) {
    return { ...base, status: "skipped", message: "Встреча с таким UID принадлежит другому сотруднику" };
  }

  if (event.cancelled) {
    if (!existing || existing.status !== "confirmed") return { ...base, status: "skipped", message: "Отменять нечего — встречи нет в хабе" };
    await db.update(bookings).set({ status: "cancelled" }).where(eq(bookings.id, existing.id));
    await sendBookingMail({ booking: existing, kind: "cancel", recipients: await peopleByIds(existing.participantIds), actor });
    return { ...base, status: "cancelled", bookingId: existing.id, message: "Встреча отменена, участники получили письмо" };
  }

  const [violation] = validateBookingTime({ start: event.start, end: event.end }, now, { ...BOOKING_RULES, stepMin: 5 });
  if (violation) return { ...base, status: "skipped", message: violation.message };

  const participantIds = [...new Set([actor.id, ...attendees.map((p) => p.id)])];
  const id = existing?.id ?? crypto.randomUUID();
  let room = matchRoom(event, office.rooms.filter((r) => r.isActive));
  let note = "";

  await db.transaction(async (tx) => {
    if (room) {
      const load = await roomLoad(tx, actor.id, event, existing?.id);
      const conflicts = await findRoomConflicts(tx, room.id, event, existing?.id);
      if (load >= 1) { note = " " + parallelRoomError + " Встреча сохранена без комнаты."; room = null; }
      else if (conflicts.length > 0) {
        note = ` «${room.name}» в это время занята — встреча сохранена без переговорки.`;
        room = null;
      }
    }
    if (existing) {
      await tx
        .update(bookings)
        .set({ title: event.title, agenda: event.description, startAt: event.start, endAt: event.end, roomId: room?.id ?? null })
        .where(eq(bookings.id, existing.id));
      await tx.delete(bookingParticipants).where(eq(bookingParticipants.bookingId, existing.id));
      await tx
        .insert(bookingParticipants)
        .values(participantIds.map((employeeId) => ({ bookingId: existing.id, employeeId })))
        .onConflictDoNothing();
    } else {
      await insertBooking(
        tx,
        {
          id,
          roomId: room?.id ?? null,
          title: event.title,
          typeId: "sync",
          agenda: event.description,
          departmentId: actor.departmentId,
          organizerId: actor.id,
          startAt: event.start,
          endAt: event.end,
          seriesId: null,
          status: "confirmed",
          requiresCheckin: Boolean(room),
          checkedInAt: null,
          source: "calendar",
          externalUid: event.uid,
          createdAt: now,
        },
        participantIds,
      );
    }
    await notify(tx, participantIds.filter((pid) => pid !== user.id), {
      kind: "invite",
      title: `${existing ? "Изменено" : "Приглашение"}: ${event.title}`,
      body: `Из календаря Outlook · ${describeWhen(event.start, event.end)}`,
      href: `/my?booking=${id}`,
    });
  });

  const saved = await getBookingById(id);
  if (saved) {
    await sendBookingMail({
      booking: saved,
      kind: existing ? "update" : "invite",
      recipients: await peopleByIds(participantIds.filter((pid) => pid !== user.id)),
      actor,
    });
  }
  const where = room ? `«${room.name}»` : "без переговорки";
  return {
    ...base,
    status: existing ? "updated" : "created",
    bookingId: id,
    message: `${where} · ${describeWhen(event.start, event.end)} · ${participantIds.length} участн.${note}`,
  };
}
