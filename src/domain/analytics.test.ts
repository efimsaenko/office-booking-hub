import { describe, expect, it } from "vitest";
import { computeAnalytics, type AnalyticsBooking } from "./analytics";
import { atLocal } from "./time";

const rooms = [
  { id: "big", name: "Олимп", capacity: 16 },
  { id: "small", name: "Теннис", capacity: 4 },
];
const at = (day: string, h: number, m = 0) => atLocal(day, h * 60 + m);
const b = (over: Partial<AnalyticsBooking> & Pick<AnalyticsBooking, "start" | "end">): AnalyticsBooking => ({
  roomId: "big",
  status: "confirmed",
  attendees: 4,
  typeId: "sync",
  ...over,
});

// Пн 2026-11-02 и вт 2026-11-03: 2 рабочих дня × 13 часов × 2 комнаты
const range = { startKey: "2026-11-02", endKey: "2026-11-03" };
const bookings: AnalyticsBooking[] = [
  b({ start: at("2026-11-02", 10), end: at("2026-11-02", 12), attendees: 4 }),
  b({ start: at("2026-11-03", 10), end: at("2026-11-03", 11), attendees: 2 }),
  b({ roomId: "small", start: at("2026-11-02", 10), end: at("2026-11-02", 11), attendees: 4, typeId: "planning" }),
  b({ roomId: "small", start: at("2026-11-03", 15), end: at("2026-11-03", 16), status: "released" }),
  b({ roomId: "small", start: at("2026-11-03", 17), end: at("2026-11-03", 18), status: "cancelled" }),
];

describe("computeAnalytics", () => {
  const result = computeAnalytics(bookings, rooms, range);

  it("считает загрузку комнат по рабочим часам", () => {
    const big = result.rooms.find((r) => r.roomId === "big");
    expect(big?.bookedMin).toBe(180);
    expect(big?.availableMin).toBe(2 * 13 * 60);
    expect(big?.utilization).toBeCloseTo(180 / 1560);
  });

  it("считает заполненность мест", () => {
    const big = result.rooms.find((r) => r.roomId === "big");
    expect(big?.avgAttendees).toBe(3);
    expect(big?.seatRatio).toBeCloseTo(3 / 16);
  });

  it("считает долю неявок среди прошедших встреч с комнатой", () => {
    expect(result.noShow.count).toBe(1);
    expect(result.noShow.rate).toBeCloseTo(1 / 4);
    expect(result.noShow.freedMin).toBe(60);
    expect(result.cancelled).toBe(1);
  });

  it("строит тепловую карту по дням недели и часам", () => {
    // понедельник 10:00 — обе комнаты заняты
    expect(result.heatmap[0][2]).toBeCloseTo(1);
    // вторник 10:00 — занята одна из двух
    expect(result.heatmap[1][2]).toBeCloseTo(0.5);
    expect(result.peak).toEqual({ weekday: 1, hour: 10, ratio: 1 });
  });

  it("сортирует комнаты по загрузке и считает типы встреч", () => {
    expect(result.rooms[0].roomId).toBe("big");
    expect(result.types).toEqual([
      { typeId: "sync", count: 2 },
      { typeId: "planning", count: 1 },
    ]);
    expect(result.totals.meetings).toBe(3);
  });

  it("находит большие комнаты, которые бронируют маленькими группами", () => {
    expect(result.oversized.map((r) => r.roomId)).toEqual(["big"]);
  });
});
