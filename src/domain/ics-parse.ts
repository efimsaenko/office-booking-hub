import { atLocal } from "./time";

/* Разбор приглашений iCalendar (RFC 5545) из Outlook / Exchange / Яндекс / Google.
   Время без явного UTC считаем московским — часовой пояс офисов компании. */

export interface ParsedEvent {
  uid: string;
  title: string;
  description: string;
  location: string;
  start: number;
  end: number;
  organizerEmail: string | null;
  attendeeEmails: string[];
  sequence: number;
  cancelled: boolean;
}

interface Property {
  name: string;
  params: Record<string, string>;
  value: string;
}

function unfold(text: string): string[] {
  return text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
}

function parseLine(line: string): Property | null {
  let inQuotes = false;
  let colon = -1;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') inQuotes = !inQuotes;
    if (line[i] === ":" && !inQuotes) {
      colon = i;
      break;
    }
  }
  if (colon < 1) return null;
  const [rawName, ...rawParams] = line.slice(0, colon).split(";");
  const params = Object.fromEntries(
    rawParams.map((p) => {
      const eq = p.indexOf("=");
      return [p.slice(0, eq).toUpperCase(), p.slice(eq + 1).replace(/^"|"$/g, "")];
    }),
  );
  return { name: rawName.toUpperCase(), params, value: line.slice(colon + 1) };
}

function unescapeText(value: string): string {
  return value.replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\");
}

const DATE_TIME_RE = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/;

/** null — событие на весь день или непонятный формат. */
function parseDateTime(prop: Property): number | null {
  if (prop.params.VALUE === "DATE") return null;
  const m = DATE_TIME_RE.exec(prop.value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, , utc] = m;
  if (utc || /^(utc|gmt|etc\/utc)$/i.test(prop.params.TZID ?? "")) {
    return Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi));
  }
  return atLocal(`${y}-${mo}-${d}`, Number(h) * 60 + Number(mi));
}

function parseDuration(value: string): number | null {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/.exec(value.trim());
  if (!m) return null;
  const minutes = Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return minutes > 0 ? minutes * 60_000 : null;
}

/* Файл приходит снаружи (почтовый сервер, загрузка пользователя): режем длину и управляющие символы. */
const LIMITS = { uid: 255, title: 200, description: 2000, location: 200 } as const;
const CONTROL_CHARS = /[\u0000-\u0008\u000b-\u001f\u007f]/g;

function clean(value: string, max: number, multiline = false): string {
  const text = value.replace(CONTROL_CHARS, "").replace(/\t/g, " ");
  return (multiline ? text : text.replace(/\n/g, " ")).trim().slice(0, max);
}

const mailto = (value: string) => value.replace(/^mailto:/i, "").trim().toLowerCase();

export function parseIcs(text: string): ParsedEvent[] {
  const lines = unfold(text);
  const methodLine = lines.map(parseLine).find((p) => p?.name === "METHOD");
  const calendarCancelled = methodLine?.value.trim().toUpperCase() === "CANCEL";
  const events: ParsedEvent[] = [];
  let current: Property[] | null = null;

  for (const line of lines) {
    if (/^BEGIN:VEVENT$/i.test(line.trim())) {
      current = [];
      continue;
    }
    if (/^END:VEVENT$/i.test(line.trim())) {
      if (current) {
        const event = toEvent(current, calendarCancelled);
        if (event) events.push(event);
      }
      current = null;
      continue;
    }
    if (current) {
      const prop = parseLine(line);
      if (prop) current.push(prop);
    }
  }
  return events;
}

function toEvent(props: Property[], calendarCancelled: boolean): ParsedEvent | null {
  const get = (name: string) => props.find((p) => p.name === name);
  const startProp = get("DTSTART");
  const start = startProp ? parseDateTime(startProp) : null;
  if (start === null) return null;
  const endProp = get("DTEND");
  const durationProp = get("DURATION");
  const end =
    (endProp ? parseDateTime(endProp) : null) ??
    (durationProp ? start + (parseDuration(durationProp.value) ?? 3_600_000) : start + 3_600_000);
  if (end <= start) return null;
  const organizer = get("ORGANIZER");
  return {
    uid: clean(get("UID")?.value ?? "", LIMITS.uid),
    title: clean(unescapeText(get("SUMMARY")?.value ?? ""), LIMITS.title) || "Встреча из календаря",
    description: clean(unescapeText(get("DESCRIPTION")?.value ?? ""), LIMITS.description, true),
    location: clean(unescapeText(get("LOCATION")?.value ?? ""), LIMITS.location),
    start,
    end,
    organizerEmail: organizer ? mailto(organizer.value) : null,
    attendeeEmails: props.filter((p) => p.name === "ATTENDEE").map((p) => mailto(p.value)),
    sequence: Number(get("SEQUENCE")?.value ?? 0) || 0,
    cancelled: calendarCancelled || get("STATUS")?.value.trim().toUpperCase() === "CANCELLED",
  };
}
