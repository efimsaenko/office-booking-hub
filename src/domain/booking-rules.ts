import type { Interval } from "./intervals";
import { localDateKey, minutesOfDay, MINUTE, DAY } from "./time";

export const BOOKING_RULES = {
  dayStartMin: 8 * 60,
  dayEndMin: 21 * 60,
  stepMin: 15,
  minDurationMin: 15,
  maxDurationMin: 4 * 60,
  maxAdvanceDays: 60,
  pastGraceMin: 5,
} as const;

export type BookingRules = { readonly [K in keyof typeof BOOKING_RULES]: number };

export type RuleViolationCode =
  | "END_BEFORE_START"
  | "TOO_SHORT"
  | "TOO_LONG"
  | "NOT_ALIGNED"
  | "OUTSIDE_HOURS"
  | "IN_PAST"
  | "TOO_FAR"
  | "MULTI_DAY";

export interface RuleViolation {
  code: RuleViolationCode;
  message: string;
}

const hh = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:00`;

/** Проверяет время брони по правилам офиса. Пустой массив — всё в порядке. */
export function validateBookingTime(
  { start, end }: Interval,
  now: number,
  rules: BookingRules = BOOKING_RULES,
): RuleViolation[] {
  if (end <= start) {
    return [{ code: "END_BEFORE_START", message: "Время окончания должно быть позже начала" }];
  }

  const violations: RuleViolation[] = [];
  const duration = (end - start) / MINUTE;
  const sameDay = localDateKey(start) === localDateKey(end - 1);

  if (duration < rules.minDurationMin) {
    violations.push({
      code: "TOO_SHORT",
      message: `Минимальная длительность — ${rules.minDurationMin} минут`,
    });
  }
  if (duration > rules.maxDurationMin) {
    violations.push({
      code: "TOO_LONG",
      message: `Максимальная длительность — ${rules.maxDurationMin / 60} часа`,
    });
  }
  if (!sameDay) {
    violations.push({ code: "MULTI_DAY", message: "Встреча должна заканчиваться в тот же день" });
  }
  const startMin = minutesOfDay(start);
  const endMin = sameDay ? minutesOfDay(end) || 24 * 60 : 24 * 60;
  if (startMin % rules.stepMin !== 0 || endMin % rules.stepMin !== 0) {
    violations.push({ code: "NOT_ALIGNED", message: `Время выбирается с шагом ${rules.stepMin} минут` });
  }
  if (startMin < rules.dayStartMin || endMin > rules.dayEndMin) {
    violations.push({
      code: "OUTSIDE_HOURS",
      message: `Переговорки доступны с ${hh(rules.dayStartMin)} до ${hh(rules.dayEndMin)}`,
    });
  }
  if (start < now - rules.pastGraceMin * MINUTE) {
    violations.push({ code: "IN_PAST", message: "Нельзя забронировать время в прошлом" });
  }
  if (start > now + rules.maxAdvanceDays * DAY) {
    violations.push({
      code: "TOO_FAR",
      message: `Бронировать можно не дальше чем на ${rules.maxAdvanceDays} дней вперёд`,
    });
  }
  return violations;
}

/* ---------- Отметка о приходе (check-in) ---------- */

export const CHECKIN = { openBeforeMin: 10, graceAfterMin: 10 } as const;

export type BookingStatus = "confirmed" | "cancelled" | "released";

export interface CheckinSubject extends Interval {
  requiresCheckin: boolean;
  checkedInAt: number | null;
  status: BookingStatus;
}

export function canCheckIn(booking: CheckinSubject, now: number): boolean {
  return (
    booking.status === "confirmed" &&
    booking.checkedInAt === null &&
    now >= booking.start - CHECKIN.openBeforeMin * MINUTE &&
    now < booking.end
  );
}

/** Неявка: отметка обязательна, а через 10 минут после начала её нет — бронь освобождается. */
export function isNoShow(booking: CheckinSubject, now: number): boolean {
  return (
    booking.status === "confirmed" &&
    booking.requiresCheckin &&
    booking.checkedInAt === null &&
    now >= booking.start + CHECKIN.graceAfterMin * MINUTE
  );
}

/* ---------- Напоминание ---------- */

export const REMINDER = { beforeMin: 60 } as const;

export interface ReminderSubject extends Interval {
  status: BookingStatus;
  createdAt: number;
  reminderSentAt: number | null;
}

/** Напоминание за час: встреча в силе, ещё не началась, напоминания не было, а бронь существовала
    уже к моменту напоминания — о встрече, созданной за 20 минут до начала, напоминать незачем. */
export function isReminderDue(booking: ReminderSubject, now: number): boolean {
  const remindAt = booking.start - REMINDER.beforeMin * MINUTE;
  return (
    booking.status === "confirmed" &&
    booking.reminderSentAt === null &&
    booking.createdAt <= remindAt &&
    now >= remindAt &&
    now < booking.start
  );
}

/* ---------- Кому видна повестка ---------- */

export interface AgendaSubject {
  organizerId: string;
  hostId: string | null;
  participantIds: readonly string[];
}

/** Повестку и заметку к записи (например, к HR) видят только участники встречи и специалист. */
export function canSeeAgenda(booking: AgendaSubject, viewerId: string | null): boolean {
  if (!viewerId) return false;
  return booking.organizerId === viewerId || booking.hostId === viewerId || booking.participantIds.includes(viewerId);
}

export function simultaneousRooms(intervals: readonly Interval[], slot: Interval) {
  const events = intervals.filter(i => i.start < slot.end && i.end > slot.start)
    .flatMap(i => [[Math.max(i.start, slot.start), 1], [Math.min(i.end, slot.end), -1]])
    .sort((a,b) => a[0] - b[0] || a[1] - b[1]);
  let active = 0, peak = 0;
  for (const [, delta] of events) peak = Math.max(peak, active += delta);
  return peak;
}
