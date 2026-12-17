import type { BookingDto } from "@/lib/types";

type MapBooking = Pick<BookingDto, "roomId" | "typeId" | "status" | "start">;

export function countMapPlannings(
  bookings: readonly MapBooking[],
  roomIds: readonly string[],
  from: number,
  until: number,
): Map<string, number> {
  const counts = new Map(roomIds.map((id) => [id, 0]));
  for (const booking of bookings) {
    if (booking.typeId !== "planning" || booking.status !== "confirmed" || !booking.roomId
      || booking.start < from || booking.start >= until) continue;
    const count = counts.get(booking.roomId);
    if (count !== undefined) counts.set(booking.roomId, count + 1);
  }
  return counts;
}
