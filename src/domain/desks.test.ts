import { describe, expect, it } from "vitest";
import { canCheckInDesk, canConfirmDesk, confirmWindow, initialDeskStatus, isDeskConfirmationOverdue, validateDeskDate } from "./desks";
import { atLocal } from "./time";

// 2026-11-03 — вторник, 2026-11-06 — пятница, 2026-11-09 — понедельник
const tuesdayNoon = atLocal("2026-11-03", 12 * 60);

describe("validateDeskDate", () => {
  it("принимает рабочие дни от сегодня до двух недель вперёд", () => {
    expect(validateDeskDate("2026-11-03", tuesdayNoon)).toBeNull();
    expect(validateDeskDate("2026-11-17", tuesdayNoon)).toBeNull();
  });

  it("отклоняет прошлое, выходные и слишком далёкие даты", () => {
    expect(validateDeskDate("2026-11-02", tuesdayNoon)).toMatch(/прошедш/);
    expect(validateDeskDate("2026-11-07", tuesdayNoon)).toMatch(/рабочие дни/);
    expect(validateDeskDate("2026-11-18", tuesdayNoon)).toMatch(/14 дней/);
  });
});

describe("подтверждение, что сотрудник придёт", () => {
  it("окно — с 18:00 предыдущего рабочего дня до 10:00 в день брони", () => {
    expect(confirmWindow("2026-11-04")).toEqual({ opensAt: atLocal("2026-11-03", 18 * 60), deadline: atLocal("2026-11-04", 10 * 60) });
    // понедельник подтверждают в пятницу вечером
    expect(confirmWindow("2026-11-09").opensAt).toBe(atLocal("2026-11-06", 18 * 60));
  });

  it("бронь на завтра ждёт подтверждения, бронь внутри окна подтверждена сразу", () => {
    expect(initialDeskStatus("2026-11-05", tuesdayNoon)).toBe("booked");
    expect(initialDeskStatus("2026-11-03", tuesdayNoon)).toBe("confirmed");
    expect(initialDeskStatus("2026-11-04", atLocal("2026-11-03", 19 * 60))).toBe("confirmed");
  });

  it("подтвердить можно только в окне, после 10:00 неподтверждённое место освобождается", () => {
    const booking = { dateKey: "2026-11-04", status: "booked" as const };
    expect(canConfirmDesk(booking, tuesdayNoon)).toBe(false);
    expect(canConfirmDesk(booking, atLocal("2026-11-03", 18 * 60))).toBe(true);
    expect(canConfirmDesk(booking, atLocal("2026-11-04", 9 * 60 + 59))).toBe(true);
    expect(isDeskConfirmationOverdue(booking, atLocal("2026-11-04", 9 * 60 + 59))).toBe(false);
    expect(isDeskConfirmationOverdue(booking, atLocal("2026-11-04", 10 * 60))).toBe(true);
    expect(isDeskConfirmationOverdue({ ...booking, status: "confirmed" }, atLocal("2026-11-04", 11 * 60))).toBe(false);
  });

  it("отметиться по QR можно в день брони, если место не освобождено", () => {
    expect(canCheckInDesk({ dateKey: "2026-11-03", status: "confirmed" }, tuesdayNoon)).toBe(true);
    expect(canCheckInDesk({ dateKey: "2026-11-03", status: "booked" }, tuesdayNoon)).toBe(true);
    expect(canCheckInDesk({ dateKey: "2026-11-04", status: "confirmed" }, tuesdayNoon)).toBe(false);
    expect(canCheckInDesk({ dateKey: "2026-11-03", status: "released" }, tuesdayNoon)).toBe(false);
  });
});
