import { describe, expect, it } from "vitest";
import { MOSCOW_3D_PRINTER, MOSCOW_FIXED_SEATS, MOSCOW_HEIGHT, MOSCOW_KITCHEN, MOSCOW_LAYOUT, MOSCOW_LOWER_DOORS, MOSCOW_OPEN_DESKS, MOSCOW_OPEN_DOOR, MOSCOW_PRINTER, MOSCOW_ROOMS, MOSCOW_WIDTH } from "./moscow-floor";
import { clearsWalls, planRoute, type Point } from "./route";

const floor = { width: MOSCOW_WIDTH, height: MOSCOW_HEIGHT, layout: MOSCOW_LAYOUT };

describe("маршруты по плану Москвы", () => {
  it("оставляет проход слева от комнаты 1 без второй стены", () => {
    expect(clearsWalls({ x: 12, y: 45 }, { x: 12, y: 145 }, MOSCOW_LAYOUT.walls!)).toBe(true);
  });
  it.each(Object.values(MOSCOW_ROOMS))("входит в переговорную $label через её дверь", (room) => {
    const route = planRoute(floor, [], room.target)!;
    expect(route).not.toBeNull();
    expect(route.points[0]).toEqual(MOSCOW_LAYOUT.start);
    expect(route.points.at(-1)).toEqual(room.target);
    expect(route.points.slice(1).every((p, i) => clearsWalls(route.points[i], p, MOSCOW_LAYOUT.walls!))).toBe(true);
    const crossings = route.points.slice(1).flatMap((b, i) => {
      const a = route.points[i];
      return room.doors.filter(({ a: jamb, b: other }) => {
        if ((a.y < jamb.y) === (b.y < jamb.y)) return false;
        const x = a.x + (b.x - a.x) * (jamb.y - a.y) / (b.y - a.y);
        return x > jamb.x && x < other.x;
      });
    });
    expect(crossings).toHaveLength(1);

    const sealed = { ...floor, layout: { ...floor.layout, walls: [...floor.layout.walls!, ...room.doors] } };
    expect(planRoute(sealed, [], room.target)).toBeNull();
  });

  it("строит маршруты к рабочим зонам, кухне и двум объектам печати", () => {
    expect(MOSCOW_FIXED_SEATS.filter(({ x }) => x < 100)).toHaveLength(6);
    expect(new Set(MOSCOW_OPEN_DESKS.map(({ id }) => id)).size).toBe(24);
    const points: Point[] = [...MOSCOW_FIXED_SEATS, MOSCOW_OPEN_DESKS[0], MOSCOW_OPEN_DESKS[23], MOSCOW_PRINTER, MOSCOW_3D_PRINTER, MOSCOW_KITCHEN.target];
    for (const point of points) {
      expect(planRoute(floor, [], point)?.points.at(-1)).toEqual({ x: point.x, y: point.y });
    }
  });

  it.each(MOSCOW_LOWER_DOORS)("маршрут в нижний кабинет проходит через отмеченную дверь", (door) => {
    const target = { x: (door.a.x + door.b.x) / 2, y: door.a.y + 35 };
    expect(planRoute(floor, [], target)).not.toBeNull();
    const sealed = { ...floor, layout: { ...floor.layout, walls: [...floor.layout.walls!, door] } };
    expect(planRoute(sealed, [], target)).toBeNull();
  });

  it("опенспейс доступен только через боковую дверь", () => {
    const sealed = { ...floor, layout: { ...floor.layout, walls: [...floor.layout.walls!, MOSCOW_OPEN_DOOR] } };
    expect(planRoute(sealed, [], MOSCOW_OPEN_DESKS[0])).toBeNull();
  });

  it("дверь добавленной кухни является единственным входом в неё", () => {
    const sealed = { ...floor, layout: { ...floor.layout, walls: [...floor.layout.walls!, MOSCOW_KITCHEN.door] } };
    expect(planRoute(sealed, [], MOSCOW_KITCHEN.target)).toBeNull();
  });

  it("не пропускает тонкую стену между центрами клеток", () => {
    expect(clearsWalls({ x: 5, y: 25 }, { x: 15, y: 25 }, [{ a: { x: 10, y: 0 }, b: { x: 10, y: 50 } }])).toBe(false);
  });
});
