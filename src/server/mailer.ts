import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { db } from "@/db/client";
import { emailOutbox, type EmailMessage } from "@/db/schema";
import { meetingType } from "@/domain/catalog";
import { buildIcs, type IcsEvent } from "@/domain/ics";
import type { WeeklyRule } from "@/domain/recurrence";
import { describeRule } from "@/domain/recurrence";
import { formatDayLong, formatRange } from "@/domain/time";
import type { BookingDto, OfficeData, PersonDto } from "@/lib/types";
import { publicOrigin } from "./origin";
import { getOfficeData } from "./queries/office";

/* Письма с приглашениями: каждое содержит .ics, поэтому встреча сама попадает в календарь
   (Outlook / Яндекс / Google). SMTP_URL задан — письма уходят в почту компании;
   нет — сохраняются во встроенном ящике «Почта» (демо без почтового сервера). */

export type MailKind = "invite" | "confirm" | "update" | "cancel";

const FROM = process.env.SMTP_FROM ?? "Office Booking Hub <hub@example.invalid>";
let transport: Transporter | null | undefined;

function getTransport(): Transporter | null {
  if (transport === undefined) {
    transport = process.env.SMTP_URL ? nodemailer.createTransport(process.env.SMTP_URL) : null;
  }
  return transport;
}

const SUBJECT: Record<MailKind, string> = {
  invite: "Приглашение",
  confirm: "Встреча создана",
  update: "Изменено",
  cancel: "Отменено",
};

const INTRO: Record<MailKind, (actor: string) => string> = {
  invite: (actor) => `${actor} приглашает вас на встречу.`,
  confirm: () => "Вы создали встречу — приглашения разосланы участникам.",
  update: (actor) => `${actor} изменил(а) встречу.`,
  cancel: (actor) => `${actor} отменил(а) встречу.`,
};

export interface BookingMail {
  booking: BookingDto;
  kind: MailKind;
  recipients: PersonDto[];
  actor: PersonDto;
  /** Правило серии: одно письмо с RRULE на всю серию планерок. */
  rule?: WeeklyRule | null;
  /** Отмена одной встречи из серии. */
  occurrenceOnly?: boolean;
}

function whereLabel(booking: BookingDto, office: OfficeData): string {
  const room = office.rooms.find((r) => r.id === booking.roomId);
  if (!room) return booking.typeId === "consultation" ? "у рабочего места специалиста" : "без переговорки";
  const city = office.offices.find((o) => o.id === room.officeId)?.city ?? "";
  return `переговорка «${room.name}», ${room.floorLevel} этаж${city ? `, ${city}` : ""}`;
}

function buildEvent(mail: BookingMail, office: OfficeData, origin: string): IcsEvent {
  const { booking, rule, occurrenceOnly } = mail;
  const people = new Map(office.people.map((p) => [p.id, p]));
  const organizer = people.get(booking.organizerId);
  const useSeries = Boolean(rule && booking.seriesId);
  return {
    uid: useSeries && booking.seriesId ? booking.seriesId : booking.id,
    title: booking.title,
    description: [booking.agenda, `Открыть в Хабе: ${origin}/my?booking=${booking.id}`].filter(Boolean).join("\n\n"),
    location: whereLabel(booking, office),
    start: booking.start,
    end: booking.end,
    organizer: { name: organizer?.fullName ?? "Office Booking Hub", email: organizer?.email ?? "hub@example.invalid" },
    attendees: booking.participantIds
      .map((id) => people.get(id))
      .filter((p) => p !== undefined)
      .map((p) => ({ name: p.fullName, email: p.email })),
    rule: useSeries && rule ? rule : undefined,
    recurrenceId: useSeries && occurrenceOnly ? booking.start : undefined,
    sequence: Math.floor(Date.now() / 1000),
    url: `${origin}/my?booking=${booking.id}`,
  };
}

function buildBody(mail: BookingMail, office: OfficeData, origin: string): string {
  const { booking, kind, actor, rule } = mail;
  const type = meetingType(booking.typeId);
  const organizer = office.people.find((p) => p.id === booking.organizerId);
  const lines = [
    INTRO[kind](actor.fullName),
    "",
    `«${booking.title}»`,
    `Тип: ${type.label} — ${type.description.toLowerCase()}`,
    `Когда: ${formatDayLong(booking.start)}, ${formatRange(booking.start, booking.end)}${rule ? ` · ${describeRule(rule)}` : ""}`,
    `Где: ${whereLabel(booking, office)}`,
    `Организатор: ${organizer?.fullName ?? "—"}`,
    `Участников: ${booking.participantIds.length}`,
  ];
  if (booking.agenda) lines.push("", "Повестка:", booking.agenda);
  lines.push(
    "",
    kind === "cancel"
      ? "Во вложении отмена — календарь уберёт встречу автоматически."
      : "Во вложении приглашение (.ics) — встреча добавится в ваш календарь.",
    `Открыть в Хабе: ${origin}/my?booking=${booking.id}`,
  );
  return lines.join("\n");
}

/** Отправляет письма участникам. Ошибки почты не ломают бронь: статус фиксируется в журнале. */
export async function sendBookingMail(mail: BookingMail): Promise<void> {
  if (mail.recipients.length === 0) return;
  const [office, origin] = await Promise.all([getOfficeData(), publicOrigin()]);
  const method = mail.kind === "cancel" ? "CANCEL" : "REQUEST";
  await deliver(mail.recipients, {
    bookingId: mail.booking.id,
    subject: `${SUBJECT[mail.kind]}: ${mail.booking.title} — ${formatDayLong(mail.booking.start)}, ${formatRange(mail.booking.start, mail.booking.end)}`,
    body: buildBody(mail, office, origin),
    ics: buildIcs(buildEvent(mail, office, origin), Date.now(), method),
    method,
  });
}

/** Напоминание за час: без .ics (встреча уже в календаре) — когда, где, как пройти и ссылка на отметку. */
export async function sendReminderMail(booking: BookingDto, recipients: PersonDto[]): Promise<void> {
  if (recipients.length === 0) return;
  const [office, origin] = await Promise.all([getOfficeData(), publicOrigin()]);
  const lines = [
    `Через час начнётся встреча «${booking.title}».`,
    "",
    `Когда: ${formatDayLong(booking.start)}, ${formatRange(booking.start, booking.end)}`,
    `Где: ${whereLabel(booking, office)}`,
  ];
  if (booking.roomId) lines.push(`Как пройти от лифтов: ${origin}/map?focus=room:${booking.roomId}&route=1`);
  if (booking.requiresCheckin) {
    lines.push("", `Отметьтесь «Я на месте» в первые 10 минут, иначе переговорка освободится: ${origin}/checkin/${booking.id}`);
  }
  lines.push("", `Открыть в Хабе: ${origin}/my?booking=${booking.id}`);
  await deliver(recipients, {
    bookingId: booking.id,
    subject: `Через час: ${booking.title} — ${formatRange(booking.start, booking.end)}`,
    body: lines.join("\n"),
    ics: null,
    method: null,
  });
}

interface OutgoingMail {
  bookingId: string;
  subject: string;
  body: string;
  ics: string | null;
  method: EmailMessage["method"];
}

async function deliver(recipients: PersonDto[], mail: OutgoingMail): Promise<void> {
  const smtp = getTransport();
  for (const recipient of recipients) {
    let status: "stored" | "sent" | "failed" = "stored";
    let error: string | null = null;
    if (smtp) {
      try {
        await smtp.sendMail({
          from: FROM,
          to: `${recipient.fullName} <${recipient.email}>`,
          subject: mail.subject,
          text: mail.body,
          ...(mail.ics && mail.method ? { icalEvent: { method: mail.method, filename: "invite.ics", content: mail.ics } } : {}),
        });
        status = "sent";
      } catch (e: unknown) {
        status = "failed";
        error = e instanceof Error ? e.message.slice(0, 300) : "Ошибка SMTP";
      }
    }
    await db.insert(emailOutbox).values({
      id: crypto.randomUUID(),
      bookingId: mail.bookingId,
      toEmail: recipient.email,
      toName: recipient.fullName,
      subject: mail.subject,
      body: mail.body,
      ics: mail.ics,
      method: mail.method,
      status,
      error,
      createdAt: Date.now(),
      readAt: null,
    });
  }
}

/** Получатели по id сотрудников (без дублей, без отсутствующих). */
export async function peopleByIds(ids: readonly string[]): Promise<PersonDto[]> {
  const office = await getOfficeData();
  const byId = new Map(office.people.map((p) => [p.id, p]));
  return [...new Set(ids)].map((id) => byId.get(id)).filter((p) => p !== undefined);
}
