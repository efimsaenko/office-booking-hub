import { describe, expect, it } from "vitest";
import { describeRoute, planRoute, routeLength, type RouteFloor } from "./route";

const floor: RouteFloor = {
  width: 400,
  height: 300,
  layout: {
    outline: { x: 10, y: 10, w: 380, h: 280 },
    corridors: [{ x: 10, y: 130, w: 380, h: 40 }],
    areas: [{ kind: "lift", label: "Лифты", rect: { x: 20, y: 180, w: 40, h: 40 } }],
  },
};
// Стена-переговорка прямо между лифтом и целью: напрямую не пройти
const wall = { id: "wall", rect: { x: 150, y: 175, w: 40, h: 110 } };
const target = { id: "target", rect: { x: 300, y: 200, w: 60, h: 60 } };

describe("planRoute", () => {
  it("ведёт от лифтов к цели в обход чужих переговорок", () => {
    const plan = planRoute(floor, [wall, target], { x: 330, y: 230, roomId: "target" });
    expect(plan).not.toBeNull();
    const points = plan?.points ?? [];
    expect(points[0]).toEqual({ x: 40, y: 200 });
    expect(points.at(-1)).toEqual({ x: 330, y: 230 });
    // ни одна точка пути не лежит внутри стены
    for (const p of points) {
      const inside = p.x > wall.rect.x && p.x < wall.rect.x + wall.rect.w && p.y > wall.rect.y && p.y < wall.rect.y + wall.rect.h;
      expect(inside).toBe(false);
    }
    expect(routeLength(points)).toBeGreaterThan(Math.hypot(330 - 40, 230 - 200));
    expect(plan?.meters).toBeGreaterThan(0);
    expect(plan?.minutes).toBeGreaterThanOrEqual(1);
  });

  it("упрощает путь до нескольких отрезков", () => {
    const plan = planRoute(floor, [wall, target], { x: 330, y: 230, roomId: "target" });
    expect(plan?.points.length).toBeLessThanOrEqual(6);
  });

  it("возвращает null, если цель замурована", () => {
    const box = { id: "box", rect: { x: 280, y: 180, w: 100, h: 100 } };
    expect(planRoute(floor, [box], { x: 330, y: 230 })).toBeNull();
  });
});

describe("describeRoute", () => {
  it("называет повороты и расстояния", () => {
    const steps = describeRoute(
      [
        { x: 0, y: 0 },
        { x: 0, y: -200 },
        { x: 300, y: -200 },
      ],
      "«Баскетбол»",
    );
    expect(steps[0]).toMatch(/Выйдите из лифта/);
    expect(steps[1]).toMatch(/направо/);
    expect(steps.at(-1)).toMatch(/«Баскетбол»/);
  });
});

describe("маршруты по планам демо-офисов", () => {
  it("от лифтов можно дойти до каждой переговорки, отдела и принтера", async () => {
    const { DEPARTMENTS, FLOOR_HEIGHT, FLOOR_WIDTH, FLOORS, ROOMS } = await import("../db/seed-data/office");
    const { PRINTERS } = await import("../db/seed-data/services");
    for (const f of FLOORS) {
      const plan = { width: FLOOR_WIDTH, height: FLOOR_HEIGHT, layout: f.layout };
      const rooms = ROOMS.filter((r) => r.floorId === f.id);
      for (const room of rooms) {
        const target = { x: room.rect.x + room.rect.w / 2, y: room.rect.y + room.rect.h / 2, roomId: room.id };
        expect(planRoute(plan, rooms, target), `переговорка ${room.id}`).not.toBeNull();
      }
      for (const d of DEPARTMENTS.filter((d) => d.floorId === f.id)) {
        expect(planRoute(plan, rooms, { x: d.zone.x + d.zone.w / 2, y: d.zone.y + d.zone.h / 2 }), `отдел ${d.id}`).not.toBeNull();
      }
      for (const p of PRINTERS.filter((p) => p.floorId === f.id)) {
        expect(planRoute(plan, rooms, p), `принтер ${p.id}`).not.toBeNull();
      }
    }
  });
});
