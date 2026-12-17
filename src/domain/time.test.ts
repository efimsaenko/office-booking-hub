import { describe, expect, it } from "vitest";
import {
  addDaysKey,
  atLocal,
  formatDateKeyRu,
  formatDayLong,
  formatDayShort,
  formatDuration,
  formatRange,
  formatTime,
  isDateKey,
  localDateKey,
  minutesOfDay,
  minutesToLabel,
  startOfLocalDay,
  todayKey,
  weekdayOf,
} from "./time";

describe("time (Europe/Moscow)", () => {
  it("atLocal строит момент времени по московским часам", () => {
    // 2026-11-02 10:30 МСК = 07:30 UTC
    expect(atLocal("2026-11-02", 10 * 60 + 30)).toBe(Date.UTC(2026, 10, 2, 7, 30));
  });

  it("localDateKey берёт московскую дату, а не UTC", () => {
    // 22:30 UTC — это уже 01:30 следующего дня по Москве
    expect(localDateKey(Date.UTC(2026, 10, 2, 22, 30))).toBe("2026-11-03");
  });

  it("minutesOfDay считает минуты от московской полуночи", () => {
    expect(minutesOfDay(Date.UTC(2026, 10, 2, 7, 30))).toBe(630);
  });

  it("weekdayOf возвращает ISO-день недели", () => {
    expect(weekdayOf("2026-11-02")).toBe(1);
    expect(weekdayOf("2026-11-08")).toBe(7);
  });

  it("addDaysKey переходит через границы месяцев", () => {
    expect(addDaysKey("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDaysKey("2026-11-02", -2)).toBe("2026-10-31");
  });

  it("formatTime выводит HH:mm по Москве", () => {
    expect(formatTime(Date.UTC(2026, 10, 2, 7, 5))).toBe("10:05");
  });

  it("startOfLocalDay возвращает московскую полночь", () => {
    expect(startOfLocalDay(Date.UTC(2026, 10, 2, 22, 30))).toBe(Date.UTC(2026, 10, 2, 21, 0));
  });

  it("форматирует даты и длительности по-русски", () => {
    const ms = Date.UTC(2026, 10, 3, 7, 0);
    expect(formatRange(ms, ms + 90 * 60_000)).toBe("10:00–11:30");
    expect(formatDayLong(ms)).toBe("вторник, 3 ноября");
    expect(formatDayShort(ms)).toMatch(/^3 нояб/);
    expect(formatDateKeyRu("2026-12-01")).toBe("01.12.2026");
    expect(minutesToLabel(545)).toBe("09:05");
    expect(formatDuration(45)).toBe("45 мин");
    expect(formatDuration(120)).toBe("2 ч");
    expect(formatDuration(80)).toBe("1 ч 20 мин");
  });

  it("проверяет и отвергает некорректные даты", () => {
    expect(isDateKey("2026-11-02")).toBe(true);
    expect(isDateKey("02.11.2026")).toBe(false);
    expect(() => atLocal("завтра", 0)).toThrow(/Некорректная дата/);
    expect(todayKey(Date.UTC(2026, 10, 2, 22, 30))).toBe("2026-11-03");
  });
});
