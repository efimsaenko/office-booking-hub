import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { employees } from "@/db/schema";
import { buildIcsFeed } from "@/domain/ics";
import { DAY } from "@/domain/time";
import { publicOrigin } from "@/server/origin";
import { getUserBookings } from "@/server/queries/bookings";
import { getOfficeData } from "@/server/queries/office";

export const dynamic = "force-dynamic";

/**
 * Личная лента календаря по секретной ссылке: Outlook / Яндекс / Google подписываются
 * и сами подтягивают все встречи из хаба. Ссылка — как пароль, её видит только владелец.
 */
export async function GET(_request: Request, { params }: RouteContext<"/api/calendar/feed/[token]">) {
  const { token } = await params;
  const clean = token.replace(/\.ics$/i, "");
  if (!/^[\w-]{16,64}$/.test(clean)) return NextResponse.json({ error: "Неверная ссылка" }, { status: 404 });
  const [user] = await db.select().from(employees).where(eq(employees.calendarToken, clean)).limit(1);
  if (!user) return NextResponse.json({ error: "Неверная ссылка" }, { status: 404 });

  const now = Date.now();
  const [list, office, origin] = await Promise.all([
    getUserBookings(user.id, { start: now - 30 * DAY, end: now + 120 * DAY }),
    getOfficeData(),
    publicOrigin(),
  ]);
  const people = new Map(office.people.map((p) => [p.id, p]));
  const rooms = new Map(office.rooms.map((r) => [r.id, r]));
  const events = list
    .filter((b) => b.status === "confirmed")
    .map((b) => {
      const organizer = people.get(b.organizerId);
      const room = b.roomId ? rooms.get(b.roomId) : undefined;
      return {
        uid: b.id,
        title: b.title,
        description: b.agenda,
        location: room ? `Переговорка «${room.name}», ${room.floorLevel} этаж` : undefined,
        start: b.start,
        end: b.end,
        organizer: { name: organizer?.fullName ?? "Office Booking Hub", email: organizer?.email ?? "hub@example.invalid" },
        attendees: [],
        url: `${origin}/my?booking=${b.id}`,
      };
    });
  return new NextResponse(buildIcsFeed(events, now, `Office Booking Hub — ${user.fullName}`), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-store" },
  });
}
