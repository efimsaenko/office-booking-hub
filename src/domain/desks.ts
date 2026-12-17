import { addDaysKey, atLocal, todayKey, weekdayOf, type DateKey } from "./time";

/* Бронь рабочих мест в опенспейсе (hot desk). Место держат только за теми, кто точно придёт:
   бронь подтверждают с вечера накануне до 10:00, иначе место освобождается для коллег.
   На каждом месте — QR-код: отметиться «Я на месте» или занять свободное место. */

export const DESK_RULES = {
  maxDaysAhead: 14,
  /** Подтверждение открывается накануне вечером… */
  confirmOpensMin: 18 * 60,
  /** …и закрывается утром в день брони: позже место отдают коллегам. */
  confirmDeadlineMin: 10 * 60,
} as const;

export type DeskBookingStatus = "booked" | "confirmed" | "checked_in" | "released" | "cancelled";
export const ACTIVE_DESK_STATUSES = ["booked", "confirmed", "checked_in"] as const satisfies readonly DeskBookingStatus[];

export const DESK_STATUS_LABEL: Record<DeskBookingStatus, string> = {
  booked: "Ждёт подтверждения",
  confirmed: "Подтверждено",
  checked_in: "На месте",
  released: "Освобождено",
  cancelled: "Отменено",
};

export interface DeskBookingSubject {
  dateKey: DateKey;
  status: DeskBookingStatus;
}

export const isActiveDeskStatus = (status: DeskBookingStatus) => (ACTIVE_DESK_STATUSES as readonly string[]).includes(status);

function previousWorkday(dateKey: DateKey): DateKey {
  let day = addDaysKey(dateKey, -1);
  while (weekdayOf(day) > 5) day = addDaysKey(day, -1);
  return day;
}

export function validateDeskDate(dateKey: DateKey, now: number): string | null {
  const today = todayKey(now);
  if (dateKey < today) return "Нельзя забронировать место на прошедший день";
  if (weekdayOf(dateKey) > 5) return "Места бронируются на рабочие дни";
  if (dateKey > addDaysKey(today, DESK_RULES.maxDaysAhead)) return `Бронировать можно не дальше чем на ${DESK_RULES.maxDaysAhead} дней вперёд`;
  return null;
}

/** Окно подтверждения: с 18:00 предыдущего рабочего дня до 10:00 дня брони. */
export function confirmWindow(dateKey: DateKey): { opensAt: number; deadline: number } {
  return {
    opensAt: atLocal(previousWorkday(dateKey), DESK_RULES.confirmOpensMin),
    deadline: atLocal(dateKey, DESK_RULES.confirmDeadlineMin),
  };
}

/** Бронь, сделанная уже внутри окна (например, на сегодня), и есть подтверждение: человек решает прямо сейчас. */
export function initialDeskStatus(dateKey: DateKey, now: number): "booked" | "confirmed" {
  return now >= confirmWindow(dateKey).opensAt ? "confirmed" : "booked";
}

export function canConfirmDesk(booking: DeskBookingSubject, now: number): boolean {
  const { opensAt, deadline } = confirmWindow(booking.dateKey);
  return booking.status === "booked" && now >= opensAt && now < deadline;
}

export function isDeskConfirmationOverdue(booking: DeskBookingSubject, now: number): boolean {
  return booking.status === "booked" && now >= confirmWindow(booking.dateKey).deadline;
}

/** Отметка по QR на самом месте — в день брони, пока место не освобождено и не отменено. */
export function canCheckInDesk(booking: DeskBookingSubject, now: number): boolean {
  return booking.dateKey === todayKey(now) && (booking.status === "booked" || booking.status === "confirmed");
}
