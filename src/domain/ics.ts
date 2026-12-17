import type { WeeklyRule } from "./recurrence";

export interface IcsPerson {
  name: string;
  email: string;
}

export interface IcsEvent {
  uid: string;
  title: string;
  description?: string;
  location?: string;
  start: number;
  end: number;
  organizer: IcsPerson;
  attendees: readonly IcsPerson[];
  /** Повтор серии (RRULE) — одно приглашение на всю серию планерок. */
  rule?: WeeklyRule;
  /** Конкретное вхождение серии (для отмены одной встречи из серии). */
  recurrenceId?: number;
  sequence?: number;
  url?: string;
}

export type IcsMethod = "REQUEST" | "CANCEL" | "PUBLISH";

const toIcsDate = (ms: number) =>
  new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

const escapeText = (value: string) =>
  value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n")
    // одиночный CR и прочие управляющие символы клиенты могут прочитать как разрыв строки — убираем
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");

const escapeParam = (value: string) => (/[;:,]/.test(value) ? `"${value.replace(/"/g, "")}"` : value);

const BYDAY = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];

export function toRRule(rule: WeeklyRule): string {
  const parts = [
    "FREQ=WEEKLY",
    `BYDAY=${[...rule.weekdays].sort((a, b) => a - b).map((d) => BYDAY[d - 1]).join(",")}`,
  ];
  if ((rule.intervalWeeks ?? 1) > 1) parts.push(`INTERVAL=${rule.intervalWeeks}`);
  if (rule.count) parts.push(`COUNT=${rule.count}`);
  else if (rule.untilDateKey) parts.push(`UNTIL=${rule.untilDateKey.replace(/-/g, "")}T235959Z`);
  return `RRULE:${parts.join(";")}`;
}

function eventLines(event: IcsEvent, now: number, method: IcsMethod): string[] {
  return [
    "BEGIN:VEVENT",
    `UID:${event.uid}@hub.example.invalid`,
    `DTSTAMP:${toIcsDate(now)}`,
    `DTSTART:${toIcsDate(event.start)}`,
    `DTEND:${toIcsDate(event.end)}`,
    ...(event.rule && event.recurrenceId === undefined ? [toRRule(event.rule)] : []),
    ...(event.recurrenceId !== undefined ? [`RECURRENCE-ID:${toIcsDate(event.recurrenceId)}`] : []),
    `SUMMARY:${escapeText(event.title)}`,
    ...(event.description ? [`DESCRIPTION:${escapeText(event.description)}`] : []),
    ...(event.location ? [`LOCATION:${escapeText(event.location)}`] : []),
    ...(event.url ? [`URL:${event.url}`] : []),
    `SEQUENCE:${event.sequence ?? 0}`,
    `STATUS:${method === "CANCEL" ? "CANCELLED" : "CONFIRMED"}`,
    `ORGANIZER;CN=${escapeParam(event.organizer.name)}:mailto:${event.organizer.email}`,
    ...event.attendees.map(
      (a) => `ATTENDEE;CN=${escapeParam(a.name)};ROLE=REQ-PARTICIPANT:mailto:${a.email}`,
    ),
    "END:VEVENT",
  ];
}

function calendar(body: string[], method: IcsMethod, name?: string): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//office Hub//Booking//RU",
    "CALSCALE:GREGORIAN",
    `METHOD:${method}`,
    ...(name ? [`X-WR-CALNAME:${escapeText(name)}`, "X-WR-TIMEZONE:Europe/Moscow"] : []),
    ...body,
    "END:VCALENDAR",
  ];
  return `${lines.join("\r\n")}\r\n`;
}

/** Файл .ics (RFC 5545) для добавления встречи в Outlook / Яндекс / Google Календарь. */
export function buildIcs(event: IcsEvent, now: number, method: IcsMethod = "REQUEST"): string {
  return calendar(eventLines(event, now, method), method);
}

/** Лента подписки: все встречи сотрудника одним календарём (METHOD:PUBLISH). */
export function buildIcsFeed(events: readonly IcsEvent[], now: number, name: string): string {
  return calendar(events.flatMap((e) => eventLines(e, now, "PUBLISH")), "PUBLISH", name);
}
