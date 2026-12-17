import { expect, it } from "vitest";
import { activityWeeks, capacityFor, moscowActivityWeeks } from "./office-activities";
import { atLocal, DAY } from "./time";

it("показывает текущую и следующую календарные недели по московскому времени", () => {
  const tuesday = atLocal("2026-12-15", 19 * 60);
  expect(moscowActivityWeeks(tuesday - 1).map(({ id, sessions }) => [id, sessions[0].start])).toEqual([
    ["boxing", tuesday],
    ["roller-club", atLocal("2026-12-17", 19 * 60)],
    ["yoga", atLocal("2026-12-18", 18 * 60 + 30)],
  ]);
  expect(moscowActivityWeeks(tuesday)[0].sessions).toEqual([
    { label: "Эта неделя", start: tuesday, available: false },
    { label: "Следующая неделя", start: tuesday + 7 * DAY, available: true },
  ]);
  expect(moscowActivityWeeks(atLocal("2026-12-21", 0))[0].sessions[0].start).toBe(tuesday + 7 * DAY);
});

it("разделяет занятия офисов и закрывает прошедшие сеансы в СПб", () => {
  const now = atLocal("2026-12-16", 18 * 60);
  const items = activityWeeks(now, "spb");
  expect(items.map(a=>a.id)).toEqual(["spb-boxing","spb-yoga","spb-karting","spb-english"]);
  expect(items.map(a=>capacityFor(a.id))).toEqual([16,16,8,10]);
  expect(items.map(a=>a.sessions[0].available)).toEqual([false,true,true,false]);
  expect(items.every(a=>a.sessions[1].available && a.sessions[1].start===a.sessions[0].start+7*DAY)).toBe(true);
  expect(items.some(a=>moscowActivityWeeks(now).some(b=>b.id===a.id))).toBe(false);
});
