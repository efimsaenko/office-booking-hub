import { describe, expect, it } from "vitest";
import { clearsWalls, planRoute, type Point, type Segment } from "./route";
import { buildWest, westDefaults, rectMiddle, SPB_FLOORS, SPB_PLACES, SPB_ROOMS } from "./spb-floor";

function crosses(points: Point[], opening: Segment) {
  return points.slice(1).some((end, i) => {
    const start = points[i];
    const horizontal = opening.a.y === opening.b.y;
    const axis = horizontal ? "y" : "x";
    const other = horizontal ? "x" : "y";
    const delta = end[axis] - start[axis];
    if (!delta) return false;
    const t = (opening.a[axis] - start[axis]) / delta;
    const coordinate = start[other] + t * (end[other] - start[other]);
    return t >= 0 && t <= 1 && coordinate >= opening.a[other] && coordinate <= opening.b[other];
  });
}

describe("Планы этажей СПб", () => {
  for (const floor of SPB_FLOORS) {
    it(`с каждого входа доступны помещения, отделы и все рабочие места · ${floor.name}`, () => {
      const roomTargets = SPB_ROOMS.filter((room) => room.floorId === floor.id)
        .map((room) => [room.id, rectMiddle(room.rect)] as const);
      const placeTargets = SPB_PLACES.filter((place) => place.floorId === floor.id)
        .map((place) => [place.id, place.target] as const);
      const workTargets = floor.workZones.flatMap(({ key, seats, zone }) =>
        [[key, rectMiddle(zone)] as const, ...seats.map((seat, index) => [`${key}/${index + 1}`, seat] as const)]);
      for (const [label, target] of [...roomTargets, ...placeTargets, ...workTargets]) {
        const route = planRoute(floor, [], target);
        expect(route, label).not.toBeNull();
        expect(route!.points.every((point, index, points) =>
          index === 0 || clearsWalls(points[index - 1], point, floor.layout.walls ?? [])), label).toBe(true);
      }
    }, 60_000);
  }

  it.each(SPB_FLOORS.slice(1))("$name · сохраняет проход с четырёх сторон увеличенного блока", (floor) => {
    expect(floor.width).toBe(2483);
    const open = { a: { x: 856, y: 490 }, b: { x: 856, y: 537 } };
    for (const target of [{ x: 675, y: 520 }, { x: 60, y: 517 }, { x: 310, y: 431 }, { x: 305, y: 712 }]) {
      const route = planRoute(floor, [], target);
      expect(route).not.toBeNull();
      expect(crosses(route!.points, open)).toBe(true);
    }
  });

  it("входит в левую нижнюю переговорную через её южную дверь", () => {
    const floor = SPB_FLOORS[1];
    const meeting = SPB_ROOMS.find((room) => room.id === "spb-7-meeting-1")!;
    const route = planRoute(floor, [], rectMiddle(meeting.rect));
    expect(route).not.toBeNull();
    expect(crosses(route!.points, { a: { x: 185, y: 687 }, b: { x: 227, y: 687 } })).toBe(true);
  });

  it.each([
    { ...westDefaults, left: 220, right: 490, kitchen: 535, aisle: 400, wc: 660 },
    { ...westDefaults, left: 90, right: 600, kitchen: 410, aisle: 365, wc: 845 },
  ])("не перекрывает обход и двери при крайних размерах $left–$right", (input) => {
    const plan = buildWest(input);
    const floor = { ...SPB_FLOORS[1], layout: plan.upperLayout };
    const points = [input.left - 34, input.right + 32].flatMap(x => [{ x, y: 420 }, { x, y: 710 }]);
    for (const [a, b] of [[0, 1], [1, 3], [3, 2], [2, 0]]) {
      expect(clearsWalls(points[a], points[b], floor.layout.walls ?? [])).toBe(true);
    }
    for (const target of [
      ...plan.upperRooms.slice(0, 4).map(room => rectMiddle(room.rect)),
      ...plan.upperDepartments.slice(0, 4).flatMap(zone => zone.seats),
      ...plan.upperPlaces.map(place => place.target),
    ]) expect(planRoute(floor, [], target)).not.toBeNull();
  }, 30000);

  it("распределяет 15 рабочих мест первого этажа и оставляет девятый этаж без переговорных", () => {
    expect(SPB_FLOORS[0].workZones.map(({ seats }) => seats.length)).toEqual([1, 8, 4, 2]);
    expect(SPB_ROOMS.filter(({ floorId }) => floorId === "f8")).toHaveLength(0);
    expect(SPB_ROOMS.find(({ id }) => id === "spb-7-amphitheater")?.capacity).toBe(15);
  });
});
