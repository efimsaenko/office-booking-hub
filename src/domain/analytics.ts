import type { BookingStatus } from "./booking-rules";
import { BOOKING_RULES } from "./booking-rules";
import { addDaysKey, atLocal, localDateKey, minutesOfDay, weekdayOf, type DateKey } from "./time";

export interface AnalyticsBooking {
  roomId: string;
  start: number;
  end: number;
  status: BookingStatus;
  attendees: number;
  typeId: string;
}

export interface AnalyticsRoom {
  id: string;
  name: string;
  capacity: number;
}

export interface RoomUsage {
  roomId: string;
  name: string;
  capacity: number;
  meetings: number;
  bookedMin: number;
  availableMin: number;
  utilization: number;
  avgAttendees: number;
  seatRatio: number;
}

export interface Analytics {
  rooms: RoomUsage[];
  /** [день недели пн..пт][час с 8:00] → доля занятых комнат */
  heatmap: number[][];
  hours: number[];
  peak: { weekday: number; hour: number; ratio: number } | null;
  noShow: { count: number; rate: number; freedMin: number };
  cancelled: number;
  types: { typeId: string; count: number }[];
  oversized: RoomUsage[];
  totals: { meetings: number; bookedMin: number; utilization: number; seatRatio: number };
}

const OVERSIZE_MIN_CAPACITY = 8;
const OVERSIZE_SEAT_RATIO = 0.4;

function workdaysBetween(startKey: DateKey, endKey: DateKey): DateKey[] {
  const days: DateKey[] = [];
  for (let key = startKey; key <= endKey; key = addDaysKey(key, 1)) {
    if (weekdayOf(key) <= 5) days.push(key);
  }
  return days;
}

function overlapMinutes(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  return Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart)) / 60_000;
}

/** Аналитика офиса за период: загрузка, неявки, тепловая карта, «комнаты не по размеру». */
export function computeAnalytics(
  bookings: readonly AnalyticsBooking[],
  rooms: readonly AnalyticsRoom[],
  range: { startKey: DateKey; endKey: DateKey },
): Analytics {
  const { dayStartMin, dayEndMin } = BOOKING_RULES;
  const days = workdaysBetween(range.startKey, range.endKey);
  const availablePerRoom = days.length * (dayEndMin - dayStartMin);
  const hours = Array.from({ length: (dayEndMin - dayStartMin) / 60 }, (_, i) => dayStartMin / 60 + i);
  const held = bookings.filter((b) => b.status === "confirmed");

  const usage: RoomUsage[] = rooms.map((room) => {
    const mine = held.filter((b) => b.roomId === room.id);
    const bookedMin = mine.reduce((sum, b) => sum + (b.end - b.start) / 60_000, 0);
    const avgAttendees = mine.length ? mine.reduce((sum, b) => sum + b.attendees, 0) / mine.length : 0;
    return {
      roomId: room.id,
      name: room.name,
      capacity: room.capacity,
      meetings: mine.length,
      bookedMin,
      availableMin: availablePerRoom,
      utilization: availablePerRoom ? bookedMin / availablePerRoom : 0,
      avgAttendees,
      seatRatio: room.capacity ? avgAttendees / room.capacity : 0,
    };
  });

  const heatmap = Array.from({ length: 5 }, (_, weekdayIdx) => {
    const dayKeys = days.filter((d) => weekdayOf(d) === weekdayIdx + 1);
    return hours.map((hour) => {
      if (dayKeys.length === 0 || rooms.length === 0) return 0;
      const busy = dayKeys.reduce((sum, d) => {
        const slotStart = atLocal(d, hour * 60);
        const slotEnd = slotStart + 3_600_000;
        return sum + held.reduce((acc, b) => acc + overlapMinutes(b.start, b.end, slotStart, slotEnd), 0);
      }, 0);
      return busy / (dayKeys.length * rooms.length * 60);
    });
  });

  let peak: Analytics["peak"] = null;
  heatmap.forEach((row, w) =>
    row.forEach((ratio, h) => {
      if (ratio > 0 && (!peak || ratio > peak.ratio)) peak = { weekday: w + 1, hour: hours[h], ratio };
    }),
  );

  const released = bookings.filter((b) => b.status === "released");
  const pastWithRoom = held.length + released.length;
  const typeCounts = held.reduce<Record<string, number>>((acc, b) => ({ ...acc, [b.typeId]: (acc[b.typeId] ?? 0) + 1 }), {});
  const totalBooked = usage.reduce((sum, r) => sum + r.bookedMin, 0);
  const totalSeats = held.reduce((sum, b) => sum + b.attendees, 0);
  const totalCapacity = held.reduce((sum, b) => sum + (rooms.find((r) => r.id === b.roomId)?.capacity ?? 0), 0);
  const sorted = [...usage].sort((a, b) => b.utilization - a.utilization);

  return {
    rooms: sorted,
    heatmap,
    hours,
    peak,
    noShow: {
      count: released.length,
      rate: pastWithRoom ? released.length / pastWithRoom : 0,
      freedMin: released.reduce((sum, b) => sum + (b.end - b.start) / 60_000, 0),
    },
    cancelled: bookings.filter((b) => b.status === "cancelled").length,
    types: Object.entries(typeCounts)
      .map(([typeId, count]) => ({ typeId, count }))
      .sort((a, b) => b.count - a.count),
    oversized: sorted.filter(
      (r) => r.capacity >= OVERSIZE_MIN_CAPACITY && r.meetings > 0 && r.seatRatio < OVERSIZE_SEAT_RATIO,
    ),
    totals: {
      meetings: held.length,
      bookedMin: totalBooked,
      utilization: rooms.length && availablePerRoom ? totalBooked / (rooms.length * availablePerRoom) : 0,
      seatRatio: totalCapacity ? totalSeats / totalCapacity : 0,
    },
  };
}

/** Брони, начавшиеся в рабочее время, для окна аналитики — помощник для сервера. */
export function isWithinWorkingDay(start: number): boolean {
  const m = minutesOfDay(start);
  return m >= BOOKING_RULES.dayStartMin && m < BOOKING_RULES.dayEndMin && weekdayOf(localDateKey(start)) <= 5;
}
