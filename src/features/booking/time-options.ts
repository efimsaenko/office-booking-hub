import { BOOKING_RULES } from "@/domain/booking-rules";
import { addDaysKey, minutesOfDay, todayKey, weekdayOf, minutesToLabel } from "@/domain/time";

export const DAY_START = BOOKING_RULES.dayStartMin;
export const DAY_END = BOOKING_RULES.dayEndMin;

export const TIME_OPTIONS = Array.from(
  { length: (DAY_END - DAY_START) / 15 + 1 },
  (_, i) => DAY_START + i * 15,
).map((m) => ({ value: m, label: minutesToLabel(m) }));

export function nextWorkday(dateKey: string): string {
  let key = addDaysKey(dateKey, 1);
  while (weekdayOf(key) > 5) key = addDaysKey(key, 1);
  return key;
}

/** Ближайший удобный слот: следующие полчаса сегодня или 10:00 следующего рабочего дня. */
export function defaultSlot(now: number, durationMin = 60): { dateKey: string; startMin: number; endMin: number } {
  const today = todayKey(now);
  const start = Math.max(DAY_START, Math.ceil((minutesOfDay(now) + 5) / 30) * 30);
  if (weekdayOf(today) <= 5 && start + durationMin <= DAY_END) {
    return { dateKey: today, startMin: start, endMin: start + durationMin };
  }
  return { dateKey: nextWorkday(today), startMin: 600, endMin: 600 + durationMin };
}
