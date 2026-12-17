import { requestTime } from "@/server/request-time";
import type { Metadata } from "next";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db/client";
import { officeRequests as requests, employees } from "@/db/schema";
import { ActivityList } from "@/features/map/activity-list";
import { Respond } from "@/features/booking/room-schedule";
import { formatDayShort, formatRange } from "@/domain/time";
import { plural } from "@/domain/text";
import { addDaysKey, atLocal, DAY, formatDuration, todayKey, weekdayOf } from "@/domain/time";
import { OpenBookingButton } from "@/features/booking/open-booking-button";
import { MyMeetings } from "@/features/dashboard/my-meetings";
import { PageHeader } from "@/features/shell/panel";
import { getUserBookings } from "@/server/queries/bookings";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Мои встречи" };

export default async function MyPage({ searchParams }: PageProps<"/my">) {
  const user = await requireUser();
  const params = await searchParams;
  const now = requestTime();
  const bookings = await getUserBookings(user.id, { start: now - 30 * DAY, end: now + 60 * DAY });
  const pending = await db.select({ r: requests, name: employees.fullName }).from(requests).innerJoin(employees,eq(employees.id,requests.author))
    .where(and(eq(requests.owner,user.id),eq(requests.status,"open"),gt(requests.end,now))).orderBy(requests.start);
  const today = todayKey(now);
  const weekStart = atLocal(addDaysKey(today, 1 - weekdayOf(today)), 0);
  const thisWeek = bookings.filter((b) => b.status === "confirmed" && b.start >= weekStart && b.start < weekStart + 7 * DAY);
  const minutes = thisWeek.reduce((sum, b) => sum + (b.end - b.start) / 60_000, 0);

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Мои встречи"
        description={`На этой неделе ${thisWeek.length} ${plural(thisWeek.length, ["встреча", "встречи", "встреч"])} · ${formatDuration(Math.round(minutes))} во встречах`}
        actions={<OpenBookingButton size="lg" />}
      />
      {pending.map(({r,name}) => <section key={r.id} className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4">
        <div><strong>{r.kind === "join" ? name + " просит добавить во встречу «" + r.detail + "»" : r.detail + " · " + (r.resource.includes("-8-") ? 9 : 8) + " этаж"}</strong>
        <p className="text-sm text-muted-foreground">{formatDayShort(r.start!)} · {formatRange(r.start!,r.end!)}</p></div>
        <Respond id={r.id} massage={r.kind === "massage"} />
      </section>)}
      <ActivityList userId={user.id} now={now} />
      <MyMeetings bookings={bookings} now={now} focusId={typeof params.booking === "string" ? params.booking : null} />
    </div>
  );
}
