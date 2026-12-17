import { describe, expect, it } from "vitest";
import { bounds, contains, distance, floorDrawing, insertDoor, transformBlocks } from "./spb-drawing";
import { defaultWest, rectMiddle, spbFloor } from "./spb-floor";
import { clearsWalls, planRoute } from "./route";

describe("Редактируемые планы СПб", () => {
  it.each(["f7", "f8"])("%s · прямой коридор, один санузел и двери закрытых блоков", id => {
    const model = floorDrawing(id, defaultWest);
    const { start, walls, doors, areas } = model.upperLayout;
    expect(areas).toHaveLength(1);
    expect(areas[0].rect.x + areas[0].rect.w).toBe(856);
    expect(start.x).toBe(1360);
    expect(clearsWalls(start, { x: 1360, y: 240 }, walls)).toBe(true);
    expect(clearsWalls({ x: 820, y: 240 }, { x: 2360, y: 240 }, walls)).toBe(true);
    expect(clearsWalls({ x: 2045, y: 240 }, { x: 2045, y: 580 }, walls)).toBe(true);
    for (const { id, box } of model.blocks) {
      if (["west-kitchen", "open", "operations", "amphitheater"].includes(id)) continue;
      expect(doors.some(d => contains(box, d.a) && contains(box, d.b)), id).toBe(true);
    }
    for (const { a, b } of doors) {
      const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      expect(walls.every(w => distance(w, center) >= 14)).toBe(true);
    }
  });
  it("перемещает четыре комнаты вместе с рабочими местами и дверями", () => {
    const { drawing, teams, upperLayout } = floorDrawing("f8", defaultWest);
    const ids = ["meeting-1", "meeting-2", "meeting-3", "focus"];
    const group = bounds(ids.map(id => drawing.boxes[id]));
    const moved = transformBlocks(drawing, ids, { ...group, x: group.x + 30, y: group.y - 10 }, upperLayout.outline);
    const model = floorDrawing("f8", defaultWest, moved);
    const old = teams.get("itsupport")!.seats[0];
    const current = model.teams.get("itsupport")!.seats[0];
    expect(current).toEqual({ x: old.x + 30, y: old.y - 10 });
    expect(moved.doors[0].a).toEqual({ x: 200, y: 528 });
    expect(planRoute({ ...spbFloor("f8")!, layout: model.upperLayout }, [], current)).not.toBeNull();
  });
  it("проём меняет доступность комнаты для маршрута", () => {
    const model = floorDrawing("f7", defaultWest);
    const room = rectMiddle(model.rooms.get("spb-7-meeting-4")!);
    const d = model.drawing;
    const wall = { a: { x: 2110, y: 440 }, b: { x: 2110, y: 614 } };
    const closed = { ...d, walls: [...d.walls.filter(l => !(l.a.x === 2110 && l.b.x === 2110 && l.a.y >= 440)), wall],
      doors: d.doors.filter(l => !(l.a.x === 2110 && l.a.y === 505)) };
    const floor = spbFloor("f7")!;
    expect(planRoute({ ...floor, layout: { ...floor.layout, ...closed } }, [], room)).toBeNull();
    const opened = insertDoor(closed, closed.walls.length - 1, { x: 2110, y: 525 });
    expect(planRoute({ ...floor, layout: { ...floor.layout, ...opened } }, [], room)).not.toBeNull();
  });
});
