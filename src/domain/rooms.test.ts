import { describe, expect, it } from "vitest";
import { roomStatus, suggestRooms, type RoomCandidate } from "./rooms";
import { atLocal } from "./time";

const at = (h: number, m = 0) => atLocal("2026-11-03", h * 60 + m);

const rooms: RoomCandidate[] = [
  { id: "chess", name: "Шахматы", capacity: 2, equipment: [], floor: 3, x: 100, y: 100 },
  { id: "hockey", name: "Хоккей", capacity: 6, equipment: ["tv", "vks"], floor: 3, x: 900, y: 100 },
  {
    id: "rugby",
    name: "Регби",
    capacity: 12,
    equipment: ["tv", "vks", "whiteboard"],
    floor: 4,
    x: 100,
    y: 100,
  },
  { id: "tennis", name: "Теннис", capacity: 4, equipment: ["tv"], floor: 3, x: 120, y: 120 },
];
const slot = { start: at(10), end: at(11) };

describe("suggestRooms", () => {
  it("отсеивает маленькие, занятые и без нужного оборудования", () => {
    const busy = { tennis: [{ start: at(10, 30), end: at(11, 30) }] };
    const result = suggestRooms(rooms, busy, { attendees: 3, equipment: ["tv"], interval: slot });
    expect(result.map((r) => r.room.id)).toEqual(["hockey", "rugby"]);
  });

  it("предпочитает комнату по размеру", () => {
    const result = suggestRooms(rooms, {}, { attendees: 5, interval: slot });
    expect(result[0].room.id).toBe("hockey");
  });

  it("при равном размере предпочитает ближайшую на том же этаже", () => {
    const result = suggestRooms(rooms, {}, {
      attendees: 4,
      interval: slot,
      near: { floor: 3, x: 110, y: 110 },
    });
    expect(result[0].room.id).toBe("tennis");
  });

  it("объясняет выбор по-русски", () => {
    const [best] = suggestRooms(rooms, {}, {
      attendees: 5,
      equipment: ["vks"],
      interval: slot,
    });
    expect(best.reasons.join(" ")).toMatch(/ВКС/);
    expect(best.reasons.join(" ")).toMatch(/мест/);
  });
});

describe("roomStatus", () => {
  const bookings = [
    { id: "1", start: at(10), end: at(11) },
    { id: "2", start: at(11, 30), end: at(12) },
  ];

  it("занята во время встречи", () => {
    const status = roomStatus(bookings, at(10, 30));
    expect(status.state).toBe("busy");
    expect(status.current?.id).toBe("1");
    expect(status.busyUntil).toBe(at(11));
    expect(status.next?.id).toBe("2");
  });

  it("цепочка встреч подряд продлевает занятость", () => {
    const chain = [
      { id: "1", start: at(10), end: at(11) },
      { id: "2", start: at(11), end: at(12) },
    ];
    expect(roomStatus(chain, at(10, 30)).busyUntil).toBe(at(12));
  });

  it("«скоро занята», если встреча начнётся в пределах 15 минут", () => {
    const status = roomStatus(bookings, at(11, 20));
    expect(status.state).toBe("soon");
    expect(status.freeUntil).toBe(at(11, 30));
  });

  it("свободна, если ближайшая встреча не скоро", () => {
    const status = roomStatus(bookings, at(11));
    expect(status.state).toBe("free");
    expect(status.freeUntil).toBe(at(11, 30));
  });

  it("свободна до конца дня, если встреч больше нет", () => {
    const status = roomStatus(bookings, at(12, 30));
    expect(status.state).toBe("free");
    expect(status.freeUntil).toBeNull();
  });
});
