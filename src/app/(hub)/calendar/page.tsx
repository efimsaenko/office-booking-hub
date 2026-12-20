import Link from "next/link";
import { Button } from "@/components/ui/button";
import { requestTime } from "@/server/request-time";
import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { employees } from "@/db/schema";
import { addDaysKey, atLocal, isDateKey, todayKey, weekdayOf } from "@/domain/time";
import { CalendarSyncDialog } from "@/features/calendar/calendar-sync";
import { IcsImportDialog } from "@/features/calendar/ics-import";
import { WeekCalendar } from "@/features/calendar/week-calendar";
import { PageHeader } from "@/features/shell/panel";
import { publicOrigin, roomMailbox } from "@/server/origin";
import { getBookingsBetween, getUserBookings } from "@/server/queries/bookings";
import { getOfficeData, getOfficeScope, roomsInOffice } from "@/server/queries/office";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Календарь" };

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const user = await requireUser();
  const params = await searchParams;
  const now = requestTime();
  const anchor = typeof params.week === "string" && isDateKey(params.week) ? params.week : todayKey(now);
  const weekStart = addDaysKey(anchor, 1 - weekdayOf(anchor));
  const scope = params.scope === "team" ? "team" : "me";
  const range = { start: atLocal(weekStart, 0), end: atLocal(addDaysKey(weekStart, 7), 0) };

  const [list, office, officeScope, origin, [row]] = await Promise.all([
    scope === "team" ? getBookingsBetween(range, user.id) : getUserBookings(user.id, range),
    getOfficeData(),
    getOfficeScope(user.floorId),
    publicOrigin(),
    db.select({ token: employees.calendarToken }).from(employees).where(eq(employees.id, user.id)).limit(1),
  ]);
  const bookings = list.filter(
    (b) =>
      b.status === "confirmed" &&
      (scope === "me" || b.departmentId === user.departmentId || b.participantIds.includes(user.id)),
  );
  const rooms = roomsInOffice(office, officeScope.activeOfficeId).filter((r) => r.isActive);

  return (
    <div className="mx-auto max-w-[1500px]">
      <PageHeader
        title="Календарь встреч"
        description="Встречи на неделю. Для занятий откройте «Мои активности». Для переноса встреч используйте подписку или файл ICS."
        actions={
          <>
            <Button asChild variant="outline"><Link href="/my#activities">Мои активности</Link></Button>
            <CalendarSyncDialog
              feedUrl={row?.token ? `${origin}/api/calendar/feed/${row.token}.ics` : `${origin}/calendar`}
              inboundUrl={`${origin}/api/integrations/calendar/inbound`}
              roomMailboxes={rooms.map((r) => ({ name: r.name, email: roomMailbox(r.id) }))}
              smtpConfigured={Boolean(process.env.SMTP_URL)}
            />
            <IcsImportDialog />
          </>
        }
      />
      <WeekCalendar weekStart={weekStart} bookings={bookings} now={now} scope={scope} />
    </div>
  );
}
