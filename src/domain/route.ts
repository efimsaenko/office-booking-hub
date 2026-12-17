/* Маршрут «как пройти» по плану этажа: от лифтов до переговорки, человека или принтера.
   План режется на сетку, стены переговорок и санузлы — препятствия, путь ищет A*,
   затем «натягивается» до нескольких прямых отрезков — как идёт человек, а не робот. */

export interface Point {
  x: number;
  y: number;
}

export interface Segment {
  a: Point;
  b: Point;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RouteFloor {
  width: number;
  height: number;
  layout: {
    outline: Rect;
    corridors: readonly Rect[];
    areas: readonly { kind: string; label: string; rect: Rect }[];
    start?: Point;
    walls?: readonly Segment[];
    obstacles?: readonly Rect[];
  };
}

export interface RoutePlan {
  points: Point[];
  meters: number;
  minutes: number;
}

const CELL = 10;
/** Узкие зазоры между переговорками на схеме — это проходы, поэтому стены не «раздуваем»,
    а клетку у стены делаем дороже: маршрут идёт серединой коридора и протискивается только там, где иначе нельзя. */
const WALL_PENALTY = 0.8;
const WALL_CLEARANCE = 7;
/** Цель у самой стены (стол у переговорки) — ищем ближайшую свободную клетку в этом радиусе. */
const SNAP_RADIUS_CELLS = 2;
/** 1 единица плана ≈ 5 см: этаж 1160 единиц ≈ 58 м. */
export const METERS_PER_UNIT = 0.05;
const WALK_METERS_PER_MIN = 75;
const SOLID_AREAS = new Set(["wc", "stairs"]);

interface Grid {
  cell: number;
  cols: number;
  rows: number;
  blocked: Uint8Array;
  walls: readonly Segment[];
}

const inside = (p: Point, r: Rect, pad = 0) =>
  p.x > r.x - pad && p.x < r.x + r.w + pad && p.y > r.y - pad && p.y < r.y + r.h + pad;

const center = (r: Rect): Point => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

function distanceToSegmentSquared(p: Point, { a, b }: Segment): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return (p.x - a.x - t * dx) ** 2 + (p.y - a.y - t * dy) ** 2;
}

export function clearsWalls(a: Point, b: Point, walls: readonly Segment[]): boolean {
  const side = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const xmin = Math.min(a.x, b.x) - WALL_CLEARANCE;
  const xmax = Math.max(a.x, b.x) + WALL_CLEARANCE;
  const ymin = Math.min(a.y, b.y) - WALL_CLEARANCE;
  const ymax = Math.max(a.y, b.y) + WALL_CLEARANCE;
  return walls.every((wall) => {
    if (Math.max(wall.a.x, wall.b.x) < xmin || Math.min(wall.a.x, wall.b.x) > xmax
      || Math.max(wall.a.y, wall.b.y) < ymin || Math.min(wall.a.y, wall.b.y) > ymax) return true;
    if (side(a, b, wall.a) * side(a, b, wall.b) < 0 && side(wall.a, wall.b, a) * side(wall.a, wall.b, b) < 0) return false;
    return Math.min(distanceToSegmentSquared(a, wall), distanceToSegmentSquared(b, wall),
      distanceToSegmentSquared(wall.a, { a, b }), distanceToSegmentSquared(wall.b, { a, b })) >= WALL_CLEARANCE ** 2;
  });
}

function buildGrid(floor: RouteFloor, obstacles: Rect[]): Grid {
  const walls = floor.layout.walls ?? [];
  const cell = walls.length ? 5 : CELL;
  const cols = Math.ceil(floor.width / cell);
  const rows = Math.ceil(floor.height / cell);
  const blocked = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = { x: (c + 0.5) * cell, y: (r + 0.5) * cell };
      const free = inside(p, floor.layout.outline) && !obstacles.some((o) => inside(p, o)) && clearsWalls(p, p, walls);
      blocked[r * cols + c] = free ? 0 : 1;
    }
  }
  return { cell, cols, rows, blocked, walls };
}

const cellOf = (grid: Grid, p: Point) => {
  const c = Math.min(grid.cols - 1, Math.max(0, Math.floor(p.x / grid.cell)));
  const r = Math.min(grid.rows - 1, Math.max(0, Math.floor(p.y / grid.cell)));
  return r * grid.cols + c;
};
const pointOf = (grid: Grid, index: number): Point => ({
  x: ((index % grid.cols) + 0.5) * grid.cell,
  y: (Math.floor(index / grid.cols) + 0.5) * grid.cell,
});

function nearestFree(grid: Grid, index: number): number | null {
  if (!grid.blocked[index]) return index;
  const c0 = index % grid.cols;
  const r0 = Math.floor(index / grid.cols);
  let best: number | null = null;
  let bestDist = Infinity;
  for (let dr = -SNAP_RADIUS_CELLS; dr <= SNAP_RADIUS_CELLS; dr++) {
    for (let dc = -SNAP_RADIUS_CELLS; dc <= SNAP_RADIUS_CELLS; dc++) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (r < 0 || c < 0 || r >= grid.rows || c >= grid.cols) continue;
      const i = r * grid.cols + c;
      const dist = Math.hypot(dr, dc);
      if (!grid.blocked[i] && dist < bestDist) {
        best = i;
        bestDist = dist;
      }
    }
  }
  return best;
}

/** Небольшая двоичная куча для открытого списка A*. */
class MinHeap {
  private items: { index: number; priority: number }[] = [];
  get size() {
    return this.items.length;
  }
  push(index: number, priority: number) {
    this.items.push({ index, priority });
    let i = this.items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.items[parent].priority <= this.items[i].priority) break;
      [this.items[parent], this.items[i]] = [this.items[i], this.items[parent]];
      i = parent;
    }
  }
  pop(): number {
    const top = this.items[0];
    const last = this.items.pop();
    if (this.items.length > 0 && last) {
      this.items[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < this.items.length && this.items[l].priority < this.items[m].priority) m = l;
        if (r < this.items.length && this.items[r].priority < this.items[m].priority) m = r;
        if (m === i) break;
        [this.items[m], this.items[i]] = [this.items[i], this.items[m]];
        i = m;
      }
    }
    return top.index;
  }
}

function nearWall(grid: Grid, index: number): boolean {
  const c = index % grid.cols;
  const r = Math.floor(index / grid.cols);
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= grid.rows || nc >= grid.cols || grid.blocked[nr * grid.cols + nc]) return true;
    }
  }
  return false;
}

function aStar(grid: Grid, start: number, goal: number): number[] | null {
  const cost = new Float64Array(grid.cols * grid.rows).fill(Infinity);
  const came = new Int32Array(grid.cols * grid.rows).fill(-1);
  const closed = new Uint8Array(grid.cols * grid.rows);
  const goalC = goal % grid.cols;
  const goalR = Math.floor(goal / grid.cols);
  const heuristic = (i: number) => {
    const dx = Math.abs((i % grid.cols) - goalC);
    const dy = Math.abs(Math.floor(i / grid.cols) - goalR);
    return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
  };
  const open = new MinHeap();
  cost[start] = 0;
  open.push(start, heuristic(start));
  while (open.size > 0) {
    const current = open.pop();
    if (closed[current]) continue;
    closed[current] = 1;
    if (current === goal) {
      const path = [current];
      while (came[path[0]] !== -1) path.unshift(came[path[0]]);
      return path;
    }
    const c = current % grid.cols;
    const r = Math.floor(current / grid.cols);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nc = c + dc;
        const nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= grid.cols || nr >= grid.rows) continue;
        const next = nr * grid.cols + nc;
        if (grid.blocked[next] || closed[next]) continue;
        // по диагонали — только если не срезаем угол стены
        if (dr !== 0 && dc !== 0 && (grid.blocked[r * grid.cols + nc] || grid.blocked[nr * grid.cols + c])) continue;
        if (grid.walls.length && !clearsWalls(pointOf(grid, current), pointOf(grid, next), grid.walls)) continue;
        const tentative = cost[current] + (dr !== 0 && dc !== 0 ? Math.SQRT2 : 1) + (nearWall(grid, next) ? WALL_PENALTY : 0);
        if (tentative < cost[next]) {
          cost[next] = tentative;
          came[next] = current;
          open.push(next, tentative + heuristic(next));
        }
      }
    }
  }
  return null;
}

function lineOfSight(grid: Grid, a: Point, b: Point): boolean {
  if (!clearsWalls(a, b, grid.walls)) return false;
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (grid.cell / 3));
  for (let i = 0; i <= steps; i++) {
    const t = steps === 0 ? 0 : i / steps;
    if (grid.blocked[cellOf(grid, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })]) return false;
  }
  return true;
}

/** «Натягиваем нить»: из каждой точки идём к самой дальней видимой. */
function simplify(grid: Grid, points: Point[]): Point[] {
  const result = [points[0]];
  let i = 0;
  while (i < points.length - 1) {
    let j = points.length - 1;
    while (j > i + 1 && !lineOfSight(grid, points[i], points[j])) j--;
    result.push(points[j]);
    i = j;
  }
  return result;
}

export function routeLength(points: readonly Point[]): number {
  return points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.y - points[i].y), 0);
}

/** Откуда начинается маршрут: лифтовой холл, если его нет — ресепшн, иначе центр этажа. */
export function routeStart(floor: RouteFloor): Point {
  if (floor.layout.start) return floor.layout.start;
  const area = floor.layout.areas.find((a) => a.kind === "lift") ?? floor.layout.areas.find((a) => a.kind === "reception");
  return area ? center(area.rect) : { x: floor.width / 2, y: floor.height / 2 };
}

export function planRoute(
  floor: RouteFloor,
  rooms: readonly { id: string; rect: Rect }[],
  target: Point & { roomId?: string },
): RoutePlan | null {
  const obstacles = [
    ...(floor.layout.obstacles ?? []),
    ...(floor.layout.walls ? [] : rooms.filter((r) => r.id !== target.roomId).map((r) => r.rect)),
    ...floor.layout.areas.filter((a) => SOLID_AREAS.has(a.kind)).map((a) => a.rect),
  ];
  const grid = buildGrid(floor, obstacles);
  const start = routeStart(floor);
  const from = nearestFree(grid, cellOf(grid, start));
  const to = nearestFree(grid, cellOf(grid, target));
  if (from === null || to === null) return null;
  const cells = aStar(grid, from, to);
  if (!cells) return null;
  const end = { x: target.x, y: target.y };
  if (grid.walls.length && (!clearsWalls(start, pointOf(grid, from), grid.walls) || !clearsWalls(pointOf(grid, to), end, grid.walls))) return null;
  const raw = [start, ...(grid.walls.length ? cells : cells.slice(1, -1)).map((i) => pointOf(grid, i)), end];
  const points = simplify(grid, raw);
  const meters = Math.round(routeLength(points) * METERS_PER_UNIT);
  return { points, meters, minutes: Math.max(1, Math.ceil(meters / WALK_METERS_PER_MIN)) };
}

const metersLabel = (units: number) => `${Math.max(1, Math.round(units * METERS_PER_UNIT))} м`;
/** Поворот меньше 30° человек не замечает — говорим «прямо». */
const SLIGHT_TURN_RAD = Math.PI / 6;

/** Шаги словами: «выйдите из лифта», «через 12 м поверните налево», «цель». */
export function describeRoute(points: readonly Point[], targetLabel: string, fromEntrance = false): string[] {
  if (points.length < 2) return [`Вы у цели: ${targetLabel}`];
  const segment = (i: number) => ({ x: points[i + 1].x - points[i].x, y: points[i + 1].y - points[i].y });
  const distance = (i: number) => metersLabel(Math.hypot(segment(i).x, segment(i).y));
  const steps = [fromEntrance ? "Начните у входа и идите по линии на плане" : `Выйдите из лифта и пройдите ${distance(0)}`];
  for (let i = 1; i < points.length - 1; i++) {
    const a = segment(i - 1);
    const b = segment(i);
    const angle = Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y);
    // на плане ось y смотрит вниз: положительный угол — поворот по часовой стрелке, то есть направо
    const turn = Math.abs(angle) < SLIGHT_TURN_RAD ? "Держитесь прямо" : angle > 0 ? "Поверните направо" : "Поверните налево";
    if (!fromEntrance || Math.abs(angle) >= SLIGHT_TURN_RAD) steps.push(fromEntrance ? turn : `${turn} — ещё ${distance(i)}`);
  }
  steps.push(`Вы у цели: ${targetLabel}`);
  return steps;
}
