import { freeWindows, overlaps, type Interval } from "./intervals";
import { atLocal, MINUTE, weekdayOf, type DateKey } from "./time";

export interface CommonSlotsQuery {
  busyByPerson: readonly (readonly Interval[])[];
  window: Interval;
  durationMin: number;
  stepMin?: number;
  limit?: number;
  now?: number;
}

/** Слоты, в которые свободны все участники. Начала выровнены по шагу (по умолчанию 30 минут). */
export function findCommonSlots({
  busyByPerson,
  window,
  durationMin,
  stepMin = 30,
  limit = 5,
  now,
}: CommonSlotsQuery): Interval[] {
  const step = stepMin * MINUTE;
  const duration = durationMin * MINUTE;
  const earliest = Math.max(window.start, now ?? window.start);
  const effectiveWindow = { start: Math.ceil(earliest / step) * step, end: window.end };
  if (effectiveWindow.start >= effectiveWindow.end) return [];

  const free = freeWindows(busyByPerson.flat(), effectiveWindow);
  const slots: Interval[] = [];
  for (const gap of free) {
    for (let start = Math.ceil(gap.start / step) * step; start + duration <= gap.end; start += step) {
      slots.push({ start, end: start + duration });
      if (slots.length >= limit) return slots;
    }
  }
  return slots;
}

export interface OfficeHoursRule {
  weekday: number;
  startMin: number;
  endMin: number;
  slotMin: number;
}

export interface SpecialistSlot extends Interval {
  isFree: boolean;
}

/** Слоты записи к специалисту на день: часы приёма минус занятость и прошедшее время. */
export function specialistSlots({
  dateKey,
  hours,
  busy,
  now,
}: {
  dateKey: DateKey;
  hours: readonly OfficeHoursRule[];
  busy: readonly Interval[];
  now: number;
}): SpecialistSlot[] {
  const weekday = weekdayOf(dateKey);
  return hours
    .filter((rule) => rule.weekday === weekday)
    .sort((a, b) => a.startMin - b.startMin)
    .flatMap((rule) => {
      const slots: SpecialistSlot[] = [];
      for (let m = rule.startMin; m + rule.slotMin <= rule.endMin; m += rule.slotMin) {
        const slot = { start: atLocal(dateKey, m), end: atLocal(dateKey, m + rule.slotMin) };
        const isFree = slot.start > now && !busy.some((b) => overlaps(b, slot));
        slots.push({ ...slot, isFree });
      }
      return slots;
    });
}
