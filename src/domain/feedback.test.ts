import { describe, expect, it } from "vitest";
import { isFeedbackDue, summarizeFeedback, type FeedbackAnswer } from "./feedback";

const answers = (typeId: FeedbackAnswer["typeId"], minutes: number, list: [boolean, FeedbackAnswer["duration"]][]): FeedbackAnswer[] =>
  list.map(([useful, duration]) => ({ typeId, minutes, useful, duration }));

describe("summarizeFeedback", () => {
  it("считает долю полезных и вердикты по каждому типу встречи", () => {
    const [planning] = summarizeFeedback(
      answers("planning", 60, [[true, "shorter"], [true, "shorter"], [false, "shorter"], [true, "ok"], [true, "ok"]]),
    );
    expect(planning).toMatchObject({ typeId: "planning", answers: 5, usefulRate: 0.8, shorterRate: 0.6, longerRate: 0 });
  });

  it("советует сократить встречу, если коллеги чаще отвечают «можно короче»", () => {
    const [planning] = summarizeFeedback(answers("planning", 60, Array.from({ length: 6 }, (_, i) => [true, i < 3 ? "shorter" : "ok"] as [boolean, "shorter" | "ok"])));
    expect(planning.suggestedMin).toBe(45);
    expect(planning.tip).toMatch(/45 мин/);
  });

  it("советует добавить времени, если его не хватает", () => {
    const [workshop] = summarizeFeedback(answers("workshop", 60, Array.from({ length: 5 }, (_, i) => [true, i < 3 ? "longer" : "ok"] as [boolean, "longer" | "ok"])));
    expect(workshop.suggestedMin).toBe(75);
    expect(workshop.tip).toMatch(/не хватает/);
  });

  it("не даёт совета по малому числу ответов и когда всё в самый раз", () => {
    const [few] = summarizeFeedback(answers("sync", 60, [[true, "shorter"], [true, "shorter"]]));
    expect(few.suggestedMin).toBeNull();
    const [fine] = summarizeFeedback(answers("sync", 30, Array.from({ length: 8 }, () => [true, "ok"] as [boolean, "ok"])));
    expect(fine.tip).toBeNull();
  });

  it("сокращает на один шаг, но не меньше чем до 15 минут", () => {
    const [standup] = summarizeFeedback(answers("planning", 30, Array.from({ length: 6 }, () => [true, "shorter"] as [boolean, "shorter"])));
    expect(standup.suggestedMin).toBe(15);
    const [short] = summarizeFeedback(answers("sync", 15, Array.from({ length: 6 }, () => [true, "shorter"] as [boolean, "shorter"])));
    expect(short.suggestedMin).toBeNull();
  });
});

describe("isFeedbackDue", () => {
  const now = Date.UTC(2026, 10, 3, 12);
  it("спрашивает о встрече, которая прошла за последние трое суток", () => {
    expect(isFeedbackDue({ end: now - 3_600_000, status: "confirmed" }, now)).toBe(true);
    expect(isFeedbackDue({ end: now + 60_000, status: "confirmed" }, now)).toBe(false);
    expect(isFeedbackDue({ end: now - 2.5 * 86_400_000, status: "confirmed" }, now)).toBe(true);
    expect(isFeedbackDue({ end: now - 4 * 86_400_000, status: "confirmed" }, now)).toBe(false);
    expect(isFeedbackDue({ end: now - 3_600_000, status: "cancelled" }, now)).toBe(false);
  });
});
