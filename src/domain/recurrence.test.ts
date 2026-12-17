import { describe, expect, it } from "vitest";
import { describeRule, expandWeekly, MAX_OCCURRENCES } from "./recurrence";
import { atLocal, localDateKey, minutesOfDay } from "./time";

const mon = { start: atLocal("2026-11-02", 600), end: atLocal("2026-11-02", 630) };
const dates = (list: { start: number }[]) => list.map((o) => localDateKey(o.start));

describe("expandWeekly", () => {
  it("повторяет по выбранным дням, сохраняя местное время", () => {
    const occ = expandWeekly(mon, { weekdays: [1, 3], count: 4 });
    expect(dates(occ)).toEqual(["2026-11-02", "2026-11-04", "2026-11-09", "2026-11-11"]);
    expect(occ.every((o) => minutesOfDay(o.start) === 600)).toBe(true);
    expect(occ.every((o) => o.end - o.start === 30 * 60_000)).toBe(true);
  });

  it("в первую неделю пропускает дни раньше первой встречи", () => {
    const wed = { start: atLocal("2026-11-04", 600), end: atLocal("2026-11-04", 660) };
    expect(dates(expandWeekly(wed, { weekdays: [1, 3], count: 3 }))).toEqual([
      "2026-11-04",
      "2026-11-09",
      "2026-11-11",
    ]);
  });

  it("всегда включает первую встречу", () => {
    expect(dates(expandWeekly(mon, { weekdays: [3], count: 3 }))).toEqual([
      "2026-11-02",
      "2026-11-04",
      "2026-11-11",
    ]);
  });

  it("останавливается на дате окончания включительно", () => {
    expect(dates(expandWeekly(mon, { weekdays: [1], untilDateKey: "2026-11-16" }))).toEqual([
      "2026-11-02",
      "2026-11-09",
      "2026-11-16",
    ]);
  });

  it("поддерживает «раз в N недель»", () => {
    expect(dates(expandWeekly(mon, { weekdays: [1], count: 3, intervalWeeks: 2 }))).toEqual([
      "2026-11-02",
      "2026-11-16",
      "2026-11-30",
    ]);
  });

  it("ограничивает серию предохранителем", () => {
    expect(expandWeekly(mon, { weekdays: [1, 2, 3, 4, 5], count: 1000 })).toHaveLength(
      MAX_OCCURRENCES,
    );
  });
});

describe("describeRule", () => {
  it("описывает правило по-русски", () => {
    expect(describeRule({ weekdays: [1, 3], count: 4 })).toBe("Каждую неделю: пн, ср · 4 раза");
    expect(describeRule({ weekdays: [2], intervalWeeks: 2, untilDateKey: "2026-12-01" })).toBe(
      "Раз в 2 недели: вт · до 01.12.2026",
    );
    expect(describeRule({ weekdays: [5], count: 5 })).toBe("Каждую неделю: пт · 5 раз");
  });
});
