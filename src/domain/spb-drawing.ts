import type { Rect } from "../db/schema";
import type { Point, Segment } from "./route";
import { meetingLayout, meetingBounds, spbFloor, spbDepartmentId, SPB_PLACES, SPB_ROOMS, rectMiddle, type WestPlan } from "./spb-floor";

export type Drawing = { boxes: Record<string, Rect>; walls: Segment[]; doors: Segment[] };
export type PlanBlock = { id: string; name: string; base: Rect; box: Rect; seats?: Point[]; capacity?: number };
const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
export function project(p: Point, from: Rect, to: Rect): Point {
  return { x: to.x + (p.x - from.x) * to.w / from.w, y: to.y + (p.y - from.y) * to.h / from.h };
}
function projectRect(r: Rect, from: Rect, to: Rect) {
  return { ...project(r, from, to), w: r.w * to.w / from.w, h: r.h * to.h / from.h };
}
export function floorDrawing(id: string, west: WestPlan, saved?: Drawing) {
  const office = spbFloor(id)!;
  const first = id === "f1";
  const layout = first ? office.layout : id==="f7" ? meetingLayout(west) : west.upperLayout;
  const s = west.settings;
  const footprints: Record<string, Rect> = {
    open: box(23, 32, 833, 228), operations: box(23, 720, 629, 99), coordination: box(652, 687, 204, 132),
    "meeting-1": box(s.left, 450, s.topSplit - s.left, 118),
    "meeting-2": box(s.topSplit, 450, s.right - s.topSplit, 118),
    "meeting-3": box(s.left, 568, s.bottomSplit - s.left, 119),
    focus: box(s.bottomSplit, 568, s.right - s.bottomSplit, 119),
    "west-kitchen": box(s.kitchen, 275, 104, s.aisle - 275),
    amphitheater: box(23, 275, s.kitchen - 128, s.aisle - 275),
    massage: box(1050, 286, 120, 176),

  };
  const blocks: PlanBlock[] = [];
  function add(key: string, name: string, r: Rect, seats?: Point[], capacity?: number) {
    const base = id==="f7" && ["meeting-1","meeting-2"].includes(key) ? r : footprints[key] ?? r;
    const candidate = saved?.boxes[key];
    const current = candidate && [candidate.x, candidate.y, candidate.w, candidate.h].every(Number.isFinite)
      && candidate.w >= 40 && candidate.h >= 40 ? candidate : base;
    const block = { id: key, name, base, box: current, seats, capacity };
    blocks.push(block);
    return block;
  }
  const expand = (r: Rect) => box(r.x - 5, r.y - 5, r.w + 10, r.h + 10);
  const teams = new Map(office.workZones.map(original => {
    const index = west.upperDepartments.findIndex(d => d.key === original.key);
    const zone = index < 0 ? original : west.upperDepartments[index];
    const key = index < 0 ? zone.key : west.upperRooms[index].key;
    const b = add(key, zone.name, expand(zone.zone), zone.seats);
    return [spbDepartmentId(id, zone.key), {
      zone: projectRect(zone.zone, b.base, b.box), seats: zone.seats.map(p => project(p, b.base, b.box)),
    }];
  }));
  const rooms = new Map(SPB_ROOMS.filter(r => r.floorId === id).map(room => {
    const key = room.id.slice(6);
    const r = first ? room.rect : meetingBounds(key,west);
    const b = add(key, room.name, expand(r), undefined, room.capacity);
    return [room.id, projectRect(r, b.base, b.box)];
  }));
  const places = SPB_PLACES.filter(p => p.floorId === id).map(place => {
    const key = place.id.slice(6);
    const value = west.upperPlaces.find(p => p.key === key) ?? place;
    const b = add(key, value.name, expand(value.rect));
    return { key, rect: projectRect(value.rect, b.base, b.box), target: project(value.target, b.base, b.box) };
  });
  const areas = layout.areas.map(area => ({ ...area, rect: add("wc", area.label, area.rect).box }));
  if (!first) {
    add("storage", "Склад", box(856, 286, 194, 176));
    add("closet", "Гардероб у склада", box(1170, 286, 110, 176));
    add("wardrobe", "Гардероб слева", box(710, 610, 146, 77));
  }
  const lift = first ? blocks.find(b => b.id === "hall")! : add("lift", "Вход / лифты", box(1230, 614, 260, 96));
  const obstacles = layout.obstacles?.map(r => {
    const owner = blocks.find(b => contains(b.base, rectMiddle(r)));
    return owner ? projectRect(r, owner.base, owner.box) : r;
  });
  const drawing: Drawing = {
    boxes: Object.fromEntries(blocks.map(b => [b.id, b.box])),
    walls: saved?.walls ?? layout.walls ?? [], doors: saved?.doors ?? layout.doors ?? [],
  };
  return { ...west, source: west, blocks, teams, rooms, drawing, upperPlaces: places, custom: !!saved,
    upperLayout: { ...layout, start: project(layout.start!, lift.base, lift.box), areas, obstacles,
      walls: drawing.walls, doors: drawing.doors } };
}
export type FloorDrawing = ReturnType<typeof floorDrawing>;
export const contains = (r: Rect, p: Point) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
export function bounds(rects: Rect[]) {
  const x = Math.min(...rects.map(r => r.x)), y = Math.min(...rects.map(r => r.y));
  return box(x, y, Math.max(...rects.map(r => r.x + r.w)) - x, Math.max(...rects.map(r => r.y + r.h)) - y);
}
export const horizontal = (line: Segment) => line.a.y === line.b.y;
export const lengthOf = ({ a, b }: Segment) => Math.hypot(b.x - a.x, b.y - a.y);
export function distance(line: Segment, p: Point) {
  const { a, b } = line;
  return Math.hypot(p.x - Math.max(a.x, Math.min(b.x, p.x)), p.y - Math.max(a.y, Math.min(b.y, p.y)));
}
function slice(line: Segment, start: number, end: number) {
  const axis = horizontal(line) ? "x" : "y";
  return { a: { ...line.a, [axis]: start }, b: { ...line.b, [axis]: end } };
}
export function splitWalls(lines: Segment[], boxes: Rect[]) {
  return lines.flatMap(line => {
    const axis = horizontal(line) ? "x" : "y";
    const size = axis === "x" ? "w" : "h";
    const cuts = new Set([line.a[axis], line.b[axis]]);
    for (const r of boxes) {
      if (axis === "x" ? line.a.y < r.y || line.a.y > r.y + r.h : line.a.x < r.x || line.a.x > r.x + r.w) continue;
      for (const value of [r[axis], r[axis] + r[size]]) if (value > line.a[axis] && value < line.b[axis]) cuts.add(value);
    }
    const sorted = [...cuts].sort((a, b) => a - b);
    return sorted.slice(1).map((end, i) => slice(line, sorted[i], end));
  });
}
export function transformBlocks(d: Drawing, ids: string[], next: Rect, outline: Rect): Drawing {
  const selected = ids.map(id => d.boxes[id]);
  const from = bounds(selected);
  const boxes = { ...d.boxes };
  for (const id of ids) boxes[id] = projectRect(boxes[id], from, next);
  const other = Object.entries(d.boxes).filter(([id]) => !ids.includes(id)).map(([, r]) => r);
  const relocate = (line: Segment) => {
    const mid = { x: (line.a.x + line.b.x) / 2, y: (line.a.y + line.b.y) / 2 };
    if (!selected.some(r => contains(r, mid))) return [line];
    const moved = { a: project(line.a, from, next), b: project(line.b, from, next) };
    const external = Math.min(mid.x - outline.x, mid.y - outline.y, outline.x + outline.w - mid.x, outline.y + outline.h - mid.y) <= 1;
    const shared = other.some(r => contains(r, mid));
    return (shared || external) && distance(line, moved.a) + distance(line, moved.b) > 0.001 ? [line, moved] : [moved];
  };
  const unique = (lines: Segment[]) => [...new Map(lines.map(l => [JSON.stringify(l), l])).values()];
  return { boxes, walls: joinWalls(splitWalls(d.walls, selected).flatMap(relocate)), doors: unique(d.doors.flatMap(relocate)) };
}
export function joinWalls(lines: Segment[]) {
  const groups = new Map<string, Segment[]>();
  for (const line of lines) {
    const key = horizontal(line) ? "y" + line.a.y : "x" + line.a.x;
    const group = groups.get(key) ?? [];
    group.push(line);
    groups.set(key, group);
  }
  return [...groups.values()].flatMap(group => {
    const axis = horizontal(group[0]) ? "x" : "y";
    const merged: Segment[] = [];
    for (const line of group.sort((l, r) => l.a[axis] - r.a[axis])) {
      const last = merged.at(-1);
      if (last && last.b[axis] >= line.a[axis]) {
        merged[merged.length - 1] = slice(last, last.a[axis], Math.max(line.b[axis], last.b[axis]));
      } else merged.push(line);
    }
    return merged;
  });
}

export function insertDoor(d: Drawing, index: number, p: Point, width = 40): Drawing {
  const wall = d.walls[index];
  if (!wall || lengthOf(wall) < width + 8) return d;
  const axis = horizontal(wall) ? "x" : "y";
  const start = Math.max(wall.a[axis] + 4, Math.min(wall.b[axis] - width - 4, p[axis] - width / 2));
  return { ...d, walls: d.walls.flatMap((l, i) => i === index ?
    [slice(l, l.a[axis], start), slice(l, start + width, l.b[axis])] : [l]),
    doors: [...d.doors, slice(wall, start, start + width)] };
}
