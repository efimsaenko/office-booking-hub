import { requestTime } from "@/server/request-time";
import type { Metadata } from "next";
import { addDaysKey, atLocal, weekdayOf, DAY, todayKey } from "@/domain/time";
import type { BookingDto } from "@/lib/types";
import { OfficeMap } from "@/features/map/office-map";
import { OfficeActivities } from "@/features/map/moscow-activities";
import { PageHeader } from "@/features/shell/panel";
import { getUserBookings, getBookingsBetween, getBookingsForDay, getRoomStatuses } from "@/server/queries/bookings";
import { getDeskBookings } from "@/server/queries/desks";
import { getContactsForDepartment } from "@/server/queries/directory";
import { getOfficeScope } from "@/server/queries/office";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Карта офиса" };

export default async function MapPage({ searchParams }: PageProps<"/map">) {
  const user = await requireUser();
  const params = await searchParams;
  const now = requestTime();
  const monday = atLocal(addDaysKey(todayKey(now),1-weekdayOf(todayKey(now))),0);
  const [mine,week, statuses, todayBookings, upcoming, myContacts, scope, deskBookings] = await Promise.all([
    getUserBookings(user.id,{ start:now,end:now+61*DAY }),
    getBookingsBetween({ start: monday, end: monday + 7 * DAY },user.id),
    getRoomStatuses(now),
    getBookingsForDay(todayKey(now), user.id),
    getBookingsBetween({ start: now, end: now + 14 * DAY }, user.id, { typeIds: ["planning", "demo"] }),
    getContactsForDepartment(user.departmentId),
    getOfficeScope(user.floorId),
    getDeskBookings(todayKey(now)),
  ]);
  const plannings: BookingDto[] = upcoming.filter((b) => b.typeId === "planning" || b.typeId === "demo");

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        title="Карта офиса"
        description="Кто где сидит, чем занимается каждый отдел и к кому идти с вопросом. Переговорки — с живым статусом."
      />
      <OfficeMap
        key={scope.activeOfficeId}
        week={week.map(({roomId,start,end,title}) => ({roomId,start,end,title}))}
        statuses={statuses}
        personal={mine.filter(b=>b.organizerId===user.id && b.roomId && b.status==="confirmed" && b.start>=atLocal(todayKey(now),1440))}
        todayBookings={todayBookings}
        plannings={plannings}
        planningFrom={now}
        planningUntil={now + 14 * DAY}
        activities={{msk:<OfficeActivities officeId="msk" employeeId={user.id} now={now} />, spb:<OfficeActivities officeId="spb" employeeId={user.id} now={now} />}}
        myContacts={myContacts}
        deskBookings={deskBookings}
        initialFocus={typeof params.focus === "string" ? params.focus : null}
        initialLayer={typeof params.layer === "string" ? params.layer : null}
        initialRoute={params.route === "1"}
      />
    </div>
  );
}
