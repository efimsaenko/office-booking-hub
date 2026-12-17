import type { FloorLayout, Rect } from "@/db/schema";
import type { Point, Segment } from "./route";
import type { RoomKind } from "./catalog";

const point = (x: number, y: number): Point => ({ x, y });
const rect = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });
const line = (x: number, y: number, toX: number, toY: number): Segment => ({ a: point(x, y), b: point(toX, toY) });

function room(label: string, capacity: number, vertices: Point[], doorEdge: number, openings: [number, number][], target: Point) {
  const x = Math.min(...vertices.map((p) => p.x));
  const y = Math.min(...vertices.map((p) => p.y));
  const bounds = rect(x, y, Math.max(...vertices.map((p) => p.x)) - x, Math.max(...vertices.map((p) => p.y)) - y);
  const a = vertices[doorEdge];
  const b = vertices[(doorEdge + 1) % vertices.length];
  const doorXs = openings.flat().sort((left, right) => (left - right) * Math.sign(b.x - a.x));
  const doorPoints = doorXs.map((doorX) => point(doorX, a.y));
  const split = [a, ...doorPoints, b];
  const doors = openings.map(([left, right]) => line(left, a.y, right, a.y));
  const walls = vertices.flatMap((vertex, index) => {
    if (index !== doorEdge) return [{ a: vertex, b: vertices[(index + 1) % vertices.length] }];
    return split.filter((_, i) => i % 2 === 0).map((start, i) => ({ a: start, b: split[i * 2 + 1] }));
  });
  return { label, name: label === "Большая" ? "Большая переговорная" : `Переговорная №${label}`, capacity, bounds, vertices, doors, walls, target };
}

// Coordinates are half-resolution pixels of the approved 2172×724 sketch.
export const MOSCOW_ROOMS = {
  swimming: room("1", 6, [point(27, 50), point(130, 50), point(117, 147), point(27, 147)], 2, [[93, 112]], point(102, 139)),
  sambo: room("2", 6, [point(297, 50), point(376, 50), point(376, 148), point(301, 148)], 2, [[309, 328]], point(318, 139)),
  handball: room("3", 8, [point(446, 50), point(568, 50), point(568, 77), point(548, 148), point(446, 148)], 3, [[453, 473]], point(463, 139)),
  badminton: room("4", 8, [point(612, 50), point(714, 50), point(714, 149), point(612, 149)], 2, [[618, 638]], point(628, 140)),
  regatta: room("Большая", 12, [point(122, 216), point(318, 216), point(318, 335), point(122, 335)], 0, [[150, 172], [263, 285]], point(220, 226)),
};

export function moscowRoom(id: string) {
  return Object.hasOwn(MOSCOW_ROOMS, id) ? MOSCOW_ROOMS[id as keyof typeof MOSCOW_ROOMS] : undefined;
}

export function moscowRoomCatalog<T extends { id: string; floorId: string; name: string; capacity: number; description: string; kind: RoomKind }>(room: T): T {
  const plan = room.floorId === "m7" ? moscowRoom(room.id) : undefined;
  if (!plan) return room;
  return { ...room, name: plan.name, capacity: plan.capacity, kind: plan.label === "Большая" ? "board" : "meeting",
    description: "7-й этаж, московский офис." };
}

export const MOSCOW_WIDTH = 1086;
export const MOSCOW_HEIGHT = 362;
export const MOSCOW_KITCHEN = {
  id: "msk-kitchen",
  bounds: rect(693, 188, 120, 147),
  door: line(705, 188, 725, 188),
  target: point(715, 199),
  breakfast: "09:30 по будням",
};
export const MOSCOW_PRINTER = point(749, 106);
export const MOSCOW_3D_PRINTER = {
  id: "pr-m7-3d", floorId: "m7" as const, name: "3D-принтер", location: "Зона печати напротив кухни",
  model: "3D-принтер", features: ["Объёмная печать"], x: 788, y: 106,
};
export const MOSCOW_OPEN_DOOR = line(815, 158, 815, 177);
const printDoor = line(723, 149, 742, 149);
const entry = line(185, 49, 232, 49);
const leftOfficeDoor = line(82, 188, 100, 188);
export const MOSCOW_LOWER_DOORS = [line(340, 188, 365, 188), line(505, 188, 530, 188), line(620, 188, 645, 188)];
const lowerWalls = [[325, 480], [480, 588], [588, 692]].flatMap(([left, right], i) => {
  const { a, b } = MOSCOW_LOWER_DOORS[i];
  return [line(left, 188, a.x, 188), line(b.x, 188, right, 188)];
});

export const MOSCOW_LAYOUT: FloorLayout = {
  outline: rect(24, 49, 998, 286),
  corridors: [],
  areas: [],
  start: point(209, 59),
  obstacles: [rect(170, 153, 106, 24), rect(147, 153, 12, 25), rect(132, 127, 33, 14)],
  walls: [
    line(24, 49, 185, 49), line(232, 49, 1022, 49),
    line(24, 335, 1022, 335),
    line(24, 188, 82, 188), line(100, 188, 122, 188), line(108, 188, 108, 335),
    ...lowerWalls, line(325, 188, 325, 335), line(480, 188, 480, 335), line(588, 188, 588, 335), line(692, 188, 692, 335),
    line(714, 49, 714, 149), line(714, 149, 723, 149), line(742, 149, 815, 149),
    line(693, 188, 705, 188), line(725, 188, 815, 188),
    line(815, 40, 815, 158), line(815, 177, 815, 335),
    ...Object.values(MOSCOW_ROOMS).flatMap((meetingRoom) => meetingRoom.walls),
  ],
  doors: [entry, ...Object.values(MOSCOW_ROOMS).flatMap((meetingRoom) => meetingRoom.doors), printDoor, MOSCOW_KITCHEN.door, MOSCOW_OPEN_DOOR, leftOfficeDoor, ...MOSCOW_LOWER_DOORS],
};

export const MOSCOW_ZONES: Record<string, Rect> = {
  partners: rect(326, 202, 152, 124),
  gr: rect(508, 202, 78, 124),
  mskoffice: rect(612, 202, 78, 124),
};

export const MOSCOW_FIXED_SEATS = [
  ...[48, 66, 84].flatMap((x) => [point(x, 234), point(x, 291)]),
  ...[375, 442].flatMap((x) => [point(x, 207), point(x - 24, 253), point(x + 24, 253), point(x, 316)]),
  ...[519, 565].flatMap((x) => [point(x, 275), point(x, 311)]),
  point(646, 208), point(623, 253), point(668, 253), point(646, 316),
  point(215, 182),
];

export const MOSCOW_OPEN_DESKS = [841, 890, 916, 966].flatMap((x) =>
  [76, 105, 135, 220, 250, 280].map((y) => point(x, y)),
).map((position, index) => {
  const number = String(index + 1).padStart(2, "0");
  return { ...position, id: `desk-m7-open-${number}`, floorId: "m7", label: `М-${number}`,
    zone: "Опенспейс", features: ["Монитор"], isActive: true };
});

export function moscowOpenSeat(id: string) {
  return MOSCOW_OPEN_DESKS.find((desk) => desk.id === id);
}
