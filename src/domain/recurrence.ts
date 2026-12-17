import type { Interval } from "./intervals";
import { plural } from "./text";
import { addDaysKey, formatDateKeyRu, localDateKey, minutesOfDay, atLocal, weekdayOf } from "./time";

export const MAX_OCCURRENCES = 52;

export const WEEKDAY_SHORT = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"] as const;

export interface WeeklyRule {
  /** ISO-дни недели: 1 — пн … 7 — вс */
  weekdays: number[];
  intervalWeeks?: number;
  count?: number;
  untilDateKey?: string;
}

/**
 * Разворачивает еженедельное правило в список встреч.
 * Местное время начала сохраняется; первая встреча входит всегда.
 */
export function expandWeekly(first: Interval, rule: WeeklyRule): Interval[] {
  const firstKey = localDateKey(first.start);
  const firstWeekday = weekdayOf(firstKey);
  const selected = rule.weekdays.length > 0 ? rule.weekdays : [firstWeekday];
  const weekdays = [...new Set(selected)].sort((a, b) => a - b);
  const intervalWeeks = Math.max(1, rule.intervalWeeks ?? 1);
  const limit = Math.min(rule.count ?? MAX_OCCURRENCES, MAX_OCCURRENCES);
  const startMin = minutesOfDay(first.start);
  const durationMs = first.end - first.start;
  const weekStartKey = addDaysKey(firstKey, 1 - firstWeekday);

  // Первая встреча входит всегда, дальше — только выбранные дни недели.
  const result: Interval[] = [{ start: first.start, end: first.end }];
  for (let week = 0; result.length < limit; week += intervalWeeks) {
    for (const weekday of weekdays) {
      const dateKey = addDaysKey(weekStartKey, week * 7 + weekday - 1);
      if (dateKey <= firstKey) continue;
      if (rule.untilDateKey && dateKey > rule.untilDateKey) return result;
      const start = atLocal(dateKey, startMin);
      result.push({ start, end: start + durationMs });
      if (result.length >= limit) return result;
    }
  }
  return result;
}

export function describeRule(rule: WeeklyRule): string {
  const intervalWeeks = rule.intervalWeeks ?? 1;
  const prefix =
    intervalWeeks === 1
      ? "Каждую неделю"
      : `Раз в ${intervalWeeks} ${plural(intervalWeeks, ["неделю", "недели", "недель"])}`;
  const days = [...rule.weekdays]
    .sort((a, b) => a - b)
    .map((d) => WEEKDAY_SHORT[d - 1])
    .join(", ");
  const limit = rule.untilDateKey
    ? `до ${formatDateKeyRu(rule.untilDateKey)}`
    : rule.count
      ? `${rule.count} ${plural(rule.count, ["раз", "раза", "раз"])}`
      : "";
  return limit ? `${prefix}: ${days} · ${limit}` : `${prefix}: ${days}`;
}
