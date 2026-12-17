import { equipmentLabel } from "./catalog";
import { overlaps, type Interval } from "./intervals";
import { plural } from "./text";
import { MINUTE } from "./time";

export interface RoomCandidate {
  id: string;
  name: string;
  capacity: number;
  equipment: readonly string[];
  floor: number;
  x: number;
  y: number;
}

export interface SuggestQuery {
  attendees: number;
  equipment?: readonly string[];
  interval: Interval;
  near?: { floor: number; x: number; y: number };
}

export interface RoomSuggestion<R extends RoomCandidate = RoomCandidate> {
  room: R;
  score: number;
  reasons: string[];
}

const OVERSIZE_PENALTY_PER_SEAT = 3;
const FLOOR_PENALTY = 25;
const DISTANCE_UNIT = 40;
const NEARBY_DISTANCE = 300;

/**
 * Подбор переговорок: свободна, вмещает всех, есть нужное оборудование.
 * Сортировка по штрафу: лишние места → этаж → расстояние. Меньше — лучше.
 */
export function suggestRooms<R extends RoomCandidate>(
  rooms: readonly R[],
  busyByRoom: Readonly<Record<string, readonly Interval[]>>,
  query: SuggestQuery,
): RoomSuggestion<R>[] {
  const required = query.equipment ?? [];
  return rooms
    .filter((room) => room.capacity >= query.attendees)
    .filter((room) => required.every((eq) => room.equipment.includes(eq)))
    .filter((room) => !(busyByRoom[room.id] ?? []).some((b) => overlaps(b, query.interval)))
    .map((room) => scoreRoom(room, query, required))
    .sort((a, b) => a.score - b.score || a.room.capacity - b.room.capacity);
}

function scoreRoom<R extends RoomCandidate>(
  room: R,
  query: SuggestQuery,
  required: readonly string[],
): RoomSuggestion<R> {
  const reasons = [
    `${room.capacity} ${plural(room.capacity, ["место", "места", "мест"])} — под ${query.attendees} ${plural(query.attendees, ["участника", "участников", "участников"])}`,
  ];
  if (required.length > 0) {
    reasons.push(`Есть ${required.map(equipmentLabel).join(", ")}`);
  }

  let score = (room.capacity - query.attendees) * OVERSIZE_PENALTY_PER_SEAT;
  if (query.near) {
    const floorDiff = Math.abs(room.floor - query.near.floor);
    const distance = Math.hypot(room.x - query.near.x, room.y - query.near.y);
    score += floorDiff * FLOOR_PENALTY + (floorDiff === 0 ? distance / DISTANCE_UNIT : 0);
    if (floorDiff === 0 && distance < NEARBY_DISTANCE) reasons.push("В двух шагах");
    else if (floorDiff === 0) reasons.push("Тот же этаж");
    else reasons.push(`${room.floor} этаж`);
  }
  return { room, score, reasons };
}

export type RoomState = "free" | "busy" | "soon";

export interface RoomStatus<B extends Interval> {
  state: RoomState;
  current: B | null;
  next: B | null;
  busyUntil: number | null;
  freeUntil: number | null;
}

export const SOON_THRESHOLD_MIN = 15;

/** Текущее состояние комнаты для карты, киоска и списка «свободно сейчас». */
export function roomStatus<B extends Interval & { id: string }>(
  bookings: readonly B[],
  now: number,
  soonMin: number = SOON_THRESHOLD_MIN,
): RoomStatus<B> {
  const sorted = [...bookings].sort((a, b) => a.start - b.start);
  const current = sorted.find((b) => b.start <= now && now < b.end) ?? null;

  if (current) {
    let busyUntil = current.end;
    for (const b of sorted) {
      if (b.start <= busyUntil && b.end > busyUntil) busyUntil = b.end;
    }
    const next = sorted.find((b) => b.id !== current.id && b.start >= current.end) ?? null;
    return { state: "busy", current, next, busyUntil, freeUntil: null };
  }

  const next = sorted.find((b) => b.start > now) ?? null;
  const freeUntil = next?.start ?? null;
  const state: RoomState = next && next.start - now <= soonMin * MINUTE ? "soon" : "free";
  return { state, current: null, next, busyUntil: null, freeUntil };
}
