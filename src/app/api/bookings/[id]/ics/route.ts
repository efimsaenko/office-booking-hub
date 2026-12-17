import { NextResponse } from "next/server";
import { canSeeAgenda } from "@/domain/booking-rules";
import { buildIcs } from "@/domain/ics";
import { getBookingById } from "@/server/queries/bookings";
import { getOfficeData } from "@/server/queries/office";
import { getCurrentUser } from "@/server/session";

export const dynamic = "force-dynamic";

/** Файл .ics: встреча из хаба в один клик попадает в Outlook / Яндекс / Google Календарь. */
export async function GET(_request: Request, { params }: RouteContext<"/api/bookings/[id]/ics">) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Требуется вход" }, { status: 401 });
  const { id } = await params;
  const booking = await getBookingById(id);
  if (!booking) return NextResponse.json({ error: "Встреча не найдена" }, { status: 404 });

  const office = await getOfficeData();
  const people = new Map(office.people.map((p) => [p.id, p]));
  const organizer = people.get(booking.organizerId);
  const room = office.rooms.find((r) => r.id === booking.roomId);
  const ics = buildIcs(
    {
      uid: booking.id,
      title: booking.title,
      // файл может скачать любой сотрудник (кнопка в календаре отдела), повестку — только участники
      description: canSeeAgenda(booking, user.id) ? booking.agenda : "",
      location: room ? `Переговорка «${room.name}», ${room.floorLevel} этаж` : undefined,
      start: booking.start,
      end: booking.end,
      organizer: { name: organizer?.fullName ?? "Office Booking Hub", email: organizer?.email ?? "hub@example.invalid" },
      attendees: booking.participantIds
        .map((pid) => people.get(pid))
        .filter((p) => p !== undefined)
        .map((p) => ({ name: p.fullName, email: p.email })),
    },
    Date.now(),
  );
  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="meeting.ics"; filename*=UTF-8''${encodeURIComponent(booking.title)}.ics`,
      "Cache-Control": "no-store",
    },
  });
}
