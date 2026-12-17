import { normalizeSearch } from "./text";
import { addDaysKey, todayKey, weekdayOf, type DateKey } from "./time";

/* Разбор быстрой брони из строки поиска (Ctrl+K), без внешних API:
   «переговорка на 6 завтра в 15 с ВКС» → дата, время, участники, оборудование. */

export interface QuickBooking {
  dateKey: DateKey;
  startMin?: number;
  endMin?: number;
  durationMin?: number;
  attendees?: number;
  equipment: string[];
  title?: string;
}

/** Слово целиком: \b в JS не работает с кириллицей. */
const word = (source: string) => new RegExp(`(?<![а-яa-z])(?:${source})(?![а-яa-z])`);

const WEEKDAYS: [RegExp, number][] = [
  [word("понедельник|пн"), 1],
  [word("вторник|вт"), 2],
  [word("среду|среда|ср"), 3],
  [word("четверг|чт"), 4],
  [word("пятницу|пятница|пт"), 5],
  [word("субботу|суббота|сб"), 6],
  [word("воскресенье|вс"), 7],
];

const EQUIPMENT: [RegExp, string][] = [
  [/вкс|видеосвяз|zoom|зум|телемост/, "vks"],
  [/экран|телевизор|(?<![а-я])тв(?![а-я])/, "tv"],
  [/доск/, "whiteboard"],
  [/проектор/, "projector"],
];

const INTENT = /переговор|брон|комнат|встреч|созвон|собрани|планерк|синк/;

/** Часы без уточнения до 8 утра считаем дневными: «в 3» → 15:00. */
function toMinutes(hours: string, minutes?: string): number {
  const h = Number(hours);
  const hour = h < 8 ? h + 12 : h;
  const minute = minutes ? Math.round(Number(minutes) / 15) * 15 : 0;
  return hour * 60 + minute;
}

function parseDate(text: string, today: DateKey): { dateKey: DateKey; found: boolean } {
  if (/послезавтра/.test(text)) return { dateKey: addDaysKey(today, 2), found: true };
  if (/завтра/.test(text)) return { dateKey: addDaysKey(today, 1), found: true };
  if (/сегодня/.test(text)) return { dateKey: today, found: true };
  for (const [pattern, weekday] of WEEKDAYS) {
    if (pattern.test(text)) {
      const delta = (weekday - weekdayOf(today) + 7) % 7;
      return { dateKey: addDaysKey(today, delta), found: true };
    }
  }
  return { dateKey: today, found: false };
}

function parseDuration(text: string): { durationMin?: number; rest: string } {
  const hours = text.match(/(\d+(?:[.,]5)?)\s*(?:часа|часов|час|ч)(?![а-я])/);
  if (hours) {
    return { durationMin: Math.round(Number(hours[1].replace(",", ".")) * 60), rest: text.replace(hours[0], " ") };
  }
  if (/полчаса/.test(text)) return { durationMin: 30, rest: text.replace("полчаса", " ") };
  const minutes = text.match(/(\d{2,3})\s*мин/);
  if (minutes) return { durationMin: Number(minutes[1]), rest: text.replace(minutes[0], " ") };
  if (word("на час").test(text)) return { durationMin: 60, rest: text.replace("на час", " ") };
  return { rest: text };
}

function parseTime(text: string): { startMin?: number; endMin?: number; rest: string } {
  const range = text.match(/(\d{1,2})[:.](\d{2})\s*[-–—]\s*(\d{1,2})(?:[:.](\d{2}))?/);
  if (range) {
    return {
      startMin: toMinutes(range[1], range[2]),
      endMin: toMinutes(range[3], range[4]),
      rest: text.replace(range[0], " "),
    };
  }
  let rest = text;
  let startMin: number | undefined;
  let endMin: number | undefined;
  const from = rest.match(/(?<![а-я])(?:в|с|со)\s+(\d{1,2})(?:[:.](\d{2}))?(?!\d)(?!\s*(?:чел|человек|участ|мест))/);
  if (from) {
    startMin = toMinutes(from[1], from[2]);
    rest = rest.replace(from[0], " ");
  }
  const to = rest.match(/(?<![а-я])до\s+(\d{1,2})(?:[:.](\d{2}))?/);
  if (to) {
    endMin = toMinutes(to[1], to[2]);
    rest = rest.replace(to[0], " ");
  }
  if (startMin === undefined) {
    const clock = rest.match(/(\d{1,2})[:.](\d{2})/);
    if (clock) {
      startMin = toMinutes(clock[1], clock[2]);
      rest = rest.replace(clock[0], " ");
    }
  }
  return { startMin, endMin, rest };
}

export function parseQuickBooking(input: string, now: number): QuickBooking | null {
  const raw = input.trim();
  if (raw.length < 3) return null;
  const quoted = raw.match(/[«"„]([^»"“]+)[»"“]/);
  const title = quoted?.[1].trim() || undefined;
  const text = normalizeSearch(quoted ? raw.replace(quoted[0], " ") : raw);

  const { dateKey, found: hasDate } = parseDate(text, todayKey(now));
  const duration = parseDuration(text);
  const time = parseTime(duration.rest);
  const people =
    time.rest.match(/(\d{1,2})\s*(?:чел|человек|участ|персон|мест)/) ??
    time.rest.match(/(?<![а-я])(?:на|для)\s+(\d{1,2})(?![\d:.])/);
  const attendees = people ? Number(people[1]) : undefined;
  const equipment = EQUIPMENT.filter(([pattern]) => pattern.test(text)).map(([, id]) => id);

  const hasSignal =
    hasDate || time.startMin !== undefined || attendees !== undefined || equipment.length > 0 || duration.durationMin !== undefined;
  const hasIntent = INTENT.test(text) || Boolean(title) || time.startMin !== undefined;
  if (!hasSignal || !hasIntent) return null;

  const endMin =
    time.endMin ?? (time.startMin !== undefined ? time.startMin + (duration.durationMin ?? 60) : undefined);
  return {
    dateKey,
    startMin: time.startMin,
    endMin,
    durationMin: duration.durationMin,
    attendees,
    equipment,
    title,
  };
}
