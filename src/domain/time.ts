import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { ru } from "date-fns/locale";

/** Все расписания офиса живут по московскому времени, в базе — UTC-миллисекунды. */
export const OFFICE_TZ = "Europe/Moscow";
export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** Дата вида YYYY-MM-DD в часовом поясе офиса. */
export type DateKey = string;

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseDateKey(dateKey: DateKey): [number, number, number] {
  const match = DATE_KEY_RE.exec(dateKey);
  if (!match) throw new Error(`Некорректная дата: ${dateKey}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function isDateKey(value: string): boolean {
  return DATE_KEY_RE.test(value) && localDateKey(atLocal(value, 0)) === value;
}

export function zoned(ms: number): TZDate {
  return new TZDate(ms, OFFICE_TZ);
}

/** Момент времени для даты и минут от полуночи по Москве. */
export function atLocal(dateKey: DateKey, minutesFromMidnight: number): number {
  const [y, m, d] = parseDateKey(dateKey);
  return new TZDate(y, m - 1, d, 0, minutesFromMidnight, OFFICE_TZ).getTime();
}

export function localDateKey(ms: number): DateKey {
  return format(zoned(ms), "yyyy-MM-dd");
}

export function minutesOfDay(ms: number): number {
  const z = zoned(ms);
  return z.getHours() * 60 + z.getMinutes();
}

export function startOfLocalDay(ms: number): number {
  return atLocal(localDateKey(ms), 0);
}

/** ISO-день недели: 1 — понедельник … 7 — воскресенье. */
export function weekdayOf(dateKey: DateKey): number {
  const [y, m, d] = parseDateKey(dateKey);
  const jsDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return jsDay === 0 ? 7 : jsDay;
}

export function addDaysKey(dateKey: DateKey, days: number): DateKey {
  const [y, m, d] = parseDateKey(dateKey);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

export function todayKey(now: number = Date.now()): DateKey {
  return localDateKey(now);
}

export function formatTime(ms: number): string {
  return format(zoned(ms), "HH:mm");
}

export function formatRange(start: number, end: number): string {
  return `${formatTime(start)}–${formatTime(end)}`;
}

/** «вторник, 3 ноября» */
export function formatDayLong(ms: number): string {
  return format(zoned(ms), "EEEE, d MMMM", { locale: ru });
}

/** «3 нояб.» */
export function formatDayShort(ms: number): string {
  return format(zoned(ms), "d MMM", { locale: ru });
}

export function formatDateKeyRu(dateKey: DateKey): string {
  const [y, m, d] = parseDateKey(dateKey);
  return `${String(d).padStart(2, "0")}.${String(m).padStart(2, "0")}.${y}`;
}

export function minutesToLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** «через 15 мин», «через 1 ч 20 мин» */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} мин`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} ч` : `${h} ч ${m} мин`;
}
