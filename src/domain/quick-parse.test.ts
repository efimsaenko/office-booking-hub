import { describe, expect, it } from "vitest";
import { parseQuickBooking } from "./quick-parse";
import { atLocal } from "./time";

const now = atLocal("2026-11-02", 12 * 60); // понедельник, 12:00

describe("parseQuickBooking", () => {
  it("понимает «переговорка на 6 завтра в 15 с ВКС»", () => {
    expect(parseQuickBooking("Переговорка на 6 завтра в 15 с ВКС", now)).toEqual({
      dateKey: "2026-11-03",
      startMin: 900,
      endMin: 960,
      durationMin: undefined,
      attendees: 6,
      equipment: ["vks"],
      title: undefined,
    });
  });

  it("понимает день недели и интервал «с … до …»", () => {
    const result = parseQuickBooking("встреча в пятницу с 14:30 до 16", now);
    expect(result).toMatchObject({ dateKey: "2026-11-06", startMin: 870, endMin: 960 });
  });

  it("часы без уточнения до 8 считает дневными, «полчаса» — длительностью", () => {
    const result = parseQuickBooking("забронируй комнату сегодня в 3 на полчаса", now);
    expect(result).toMatchObject({ dateKey: "2026-11-02", startMin: 900, endMin: 930, durationMin: 30 });
    expect(result?.attendees).toBeUndefined();
  });

  it("берёт название из кавычек и оборудование", () => {
    const result = parseQuickBooking("«Ретро спринта» завтра 10:00-11:30 доска", now);
    expect(result).toMatchObject({
      title: "Ретро спринта",
      startMin: 600,
      endMin: 690,
      equipment: ["whiteboard"],
    });
  });

  it("не путает длительность с числом участников", () => {
    const result = parseQuickBooking("на 2 часа в 11", now);
    expect(result).toMatchObject({ startMin: 660, endMin: 780, durationMin: 120 });
    expect(result?.attendees).toBeUndefined();
  });

  it("явное число людей и экран", () => {
    const result = parseQuickBooking("созвон для 4 человек в 10.30 с экраном", now);
    expect(result).toMatchObject({ attendees: 4, startMin: 630, endMin: 690, equipment: ["tv"] });
  });

  it("обычный поисковый запрос не считается бронью", () => {
    expect(parseQuickBooking("Участник 22", now)).toBeNull();
    expect(parseQuickBooking("hr", now)).toBeNull();
    expect(parseQuickBooking("срочно отпуск", now)).toBeNull();
  });
});
