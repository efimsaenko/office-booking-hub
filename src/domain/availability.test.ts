import { describe, expect, it } from "vitest";
import { findCommonSlots, specialistSlots } from "./availability";
import { atLocal, formatTime } from "./time";

const day = "2026-11-03"; // вторник
const at = (h: number, m = 0) => atLocal(day, h * 60 + m);

describe("findCommonSlots", () => {
  const busyA = [{ start: at(9), end: at(10) }];
  const busyB = [{ start: at(10), end: at(11) }];

  it("находит ближайшие слоты, когда свободны все", () => {
    const slots = findCommonSlots({
      busyByPerson: [busyA, busyB],
      window: { start: at(9), end: at(13) },
      durationMin: 60,
      limit: 2,
    });
    expect(slots).toEqual([
      { start: at(11), end: at(12) },
      { start: at(11, 30), end: at(12, 30) },
    ]);
  });

  it("не предлагает слоты в прошлом", () => {
    const slots = findCommonSlots({
      busyByPerson: [busyA, busyB],
      window: { start: at(9), end: at(13) },
      durationMin: 60,
      now: at(11, 10),
    });
    expect(slots[0]).toEqual({ start: at(11, 30), end: at(12, 30) });
  });

  it("возвращает пустой список, если общего окна нет", () => {
    const slots = findCommonSlots({
      busyByPerson: [[{ start: at(9), end: at(11) }], [{ start: at(11), end: at(13) }]],
      window: { start: at(9), end: at(13) },
      durationMin: 30,
    });
    expect(slots).toEqual([]);
  });
});

describe("specialistSlots", () => {
  const hours = [{ weekday: 2, startMin: 11 * 60, endMin: 13 * 60, slotMin: 30 }];

  it("режет часы приёма на слоты и помечает занятые", () => {
    const slots = specialistSlots({
      dateKey: day,
      hours,
      busy: [{ start: at(11, 30), end: at(12) }],
      now: at(8),
    });
    expect(slots.map((s) => [formatTime(s.start), s.isFree])).toEqual([
      ["11:00", true],
      ["11:30", false],
      ["12:00", true],
      ["12:30", true],
    ]);
  });

  it("в дни без приёма слотов нет", () => {
    expect(specialistSlots({ dateKey: "2026-11-04", hours, busy: [], now: at(8) })).toEqual([]);
  });

  it("прошедшие слоты недоступны", () => {
    const slots = specialistSlots({ dateKey: day, hours, busy: [], now: at(11, 40) });
    expect(slots.map((s) => s.isFree)).toEqual([false, false, true, true]);
  });
});
