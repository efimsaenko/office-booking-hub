import { describe, expect, it } from "vitest";
import { canCheckIn, canSeeAgenda, isNoShow, isReminderDue, validateBookingTime } from "./booking-rules";
import { atLocal } from "./time";

const day = "2026-11-03";
const at = (h: number, m = 0) => atLocal(day, h * 60 + m);
const now = atLocal("2026-11-02", 12 * 60);
const codes = (start: number, end: number, nowMs = now) =>
  validateBookingTime({ start, end }, nowMs).map((v) => v.code);

describe("validateBookingTime", () => {
  it("принимает корректный слот на час", () => {
    expect(validateBookingTime({ start: at(10), end: at(11) }, now)).toEqual([]);
  });

  it("отклоняет конец раньше начала", () => {
    expect(codes(at(11), at(10))).toContain("END_BEFORE_START");
  });

  it("отклоняет слишком короткие и слишком длинные встречи", () => {
    expect(codes(at(10), at(10, 10))).toContain("TOO_SHORT");
    expect(codes(at(9), at(14))).toContain("TOO_LONG");
  });

  it("требует шаг 15 минут", () => {
    expect(codes(at(10, 5), at(11))).toContain("NOT_ALIGNED");
  });

  it("не пускает за пределы рабочего дня 08:00–21:00", () => {
    expect(codes(at(7, 45), at(8, 30))).toContain("OUTSIDE_HOURS");
    expect(codes(at(20, 30), at(21, 15))).toContain("OUTSIDE_HOURS");
    expect(codes(at(20), at(21))).toEqual([]);
  });

  it("запрещает бронь в прошлом, но даёт 5 минут форы", () => {
    const today = (h: number, m = 0) => atLocal("2026-11-02", h * 60 + m);
    expect(codes(today(11, 45), today(12, 30))).toContain("IN_PAST");
    expect(codes(today(12), today(12, 30), today(12, 4))).toEqual([]);
  });

  it("запрещает бронь дальше чем на 60 дней", () => {
    const far = atLocal("2027-01-15", 10 * 60);
    expect(codes(far, far + 60 * 60_000)).toContain("TOO_FAR");
  });

  it("запрещает встречи через полночь", () => {
    expect(codes(at(20), atLocal("2026-11-04", 9 * 60))).toContain("MULTI_DAY");
  });

  it("возвращает понятные сообщения на русском", () => {
    const [violation] = validateBookingTime({ start: at(11), end: at(10) }, now);
    expect(violation.message).toMatch(/окончани/i);
  });
});

describe("check-in", () => {
  const booking = {
    start: at(10),
    end: at(11),
    requiresCheckin: true,
    checkedInAt: null,
    status: "confirmed" as const,
  };

  it("отметка открывается за 10 минут до начала и до конца встречи", () => {
    expect(canCheckIn(booking, at(9, 49))).toBe(false);
    expect(canCheckIn(booking, at(9, 50))).toBe(true);
    expect(canCheckIn(booking, at(10, 30))).toBe(true);
    expect(canCheckIn(booking, at(11))).toBe(false);
  });

  it("считает неявкой, если через 10 минут после начала никто не отметился", () => {
    expect(isNoShow(booking, at(10, 9))).toBe(false);
    expect(isNoShow(booking, at(10, 10))).toBe(true);
  });

  it("не трогает отмеченные брони и брони без обязательной отметки", () => {
    expect(isNoShow({ ...booking, checkedInAt: at(10, 2) }, at(10, 30))).toBe(false);
    expect(isNoShow({ ...booking, requiresCheckin: false }, at(10, 30))).toBe(false);
    expect(isNoShow({ ...booking, status: "cancelled" }, at(10, 30))).toBe(false);
  });
});

describe("canSeeAgenda", () => {
  const appointment = { organizerId: "anna", hostId: "hr", participantIds: ["anna", "hr"] };

  it("заметку к записи видят организатор, специалист и участники", () => {
    expect(canSeeAgenda(appointment, "anna")).toBe(true);
    expect(canSeeAgenda(appointment, "hr")).toBe(true);
    expect(canSeeAgenda({ ...appointment, participantIds: ["anna", "hr", "lead"] }, "lead")).toBe(true);
  });

  it("коллеги со стороны и экран без входа её не видят", () => {
    expect(canSeeAgenda(appointment, "colleague")).toBe(false);
    expect(canSeeAgenda(appointment, null)).toBe(false);
  });
});

describe("isReminderDue", () => {
  const start = at(15);
  const meeting = { start, end: at(16), status: "confirmed" as const, createdAt: at(9), reminderSentAt: null };

  it("напоминает в последний час перед началом", () => {
    expect(isReminderDue(meeting, at(14))).toBe(true);
    expect(isReminderDue(meeting, at(14, 50))).toBe(true);
  });

  it("не напоминает раньше, после начала и повторно", () => {
    expect(isReminderDue(meeting, at(13, 59))).toBe(false);
    expect(isReminderDue(meeting, start)).toBe(false);
    expect(isReminderDue({ ...meeting, reminderSentAt: at(14) }, at(14, 30))).toBe(false);
  });

  it("не напоминает об отменённой встрече и о брони, сделанной меньше чем за час", () => {
    expect(isReminderDue({ ...meeting, status: "cancelled" }, at(14, 30))).toBe(false);
    expect(isReminderDue({ ...meeting, createdAt: at(14, 20) }, at(14, 30))).toBe(false);
  });
});

import { simultaneousRooms } from "./booking-rules";

describe("Параллельные переговорные", () => {
  it("разрешает стыкующиеся брони и считает только одновременные", () => {
    const rooms = [{start:10,end:12},{start:12,end:14}];
    expect(simultaneousRooms(rooms,{start:14,end:16})).toBe(0);
    expect(simultaneousRooms(rooms,{start:11,end:13})).toBe(1);
    expect(simultaneousRooms([...rooms,{start:11,end:13}],{start:10,end:12})).toBe(2);
  });
});
