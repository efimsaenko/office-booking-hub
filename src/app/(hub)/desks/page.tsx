import { leadsTeam, teamDesk } from "@/domain/team-shifts";
import { TeamShift } from "@/features/office/team-shift";
import { requestTime } from "@/server/request-time";
import type { Metadata } from "next";
import { QrCode } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { WEEKDAY_SHORT } from "@/domain/recurrence";
import { addDaysKey, atLocal, formatDayShort, todayKey, weekdayOf } from "@/domain/time";
import { DeskBoard } from "@/features/office/desk-board";
import { PageHeader } from "@/features/shell/panel";
import { getDeskBookings, getMyDeskBookings } from "@/server/queries/desks";
import { getOfficeData, getOfficeScope } from "@/server/queries/office";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Рабочие места" };

const DAYS_SHOWN = 10;

function upcomingWorkdays(today: string): { key: string; label: string }[] {
  const days: { key: string; label: string }[] = [];
  for (let d = today; days.length < DAYS_SHOWN; d = addDaysKey(d, 1)) {
    if (weekdayOf(d) > 5) continue;
    const prefix = d === today ? "Сегодня" : d === addDaysKey(today, 1) ? "Завтра" : WEEKDAY_SHORT[weekdayOf(d) - 1];
    days.push({ key: d, label: `${prefix}, ${formatDayShort(atLocal(d, 12 * 60))}` });
  }
  return days;
}

/** Места в опенспейсе на день: гибридный график и командировки. */
export default async function DesksPage({ searchParams }: PageProps<"/desks">) {
  const user = await requireUser();
  const params = await searchParams;
  const from = Number(params.from), to = Number(params.to);
  const initial = from>=480 && to<=1260 && from < to && !(from%15) && !(to%15) ? {from,to} : {from:480,to:1260};
  const now = requestTime();
  const today = todayKey(now);
  const days = upcomingWorkdays(today);
  const dateKey = typeof params.date === "string" && days.some((d) => d.key === params.date) ? params.date : days[0].key;
  const [office, scope, bookings, mine] = await Promise.all([
    getOfficeData(),
    getOfficeScope(user.floorId),
    getDeskBookings(dateKey),
    getMyDeskBookings(user.id, today),
  ]);
  const requestedDesk = typeof params.desk === "string" ? office.desks.find((d) => d.id === params.desk && d.isActive) : undefined;
  const requestedOffice = office.offices.find((o) => o.id === params.office);
  const officeId = requestedDesk?.officeId ?? requestedOffice?.id ?? scope.activeOfficeId;
  const desks = office.desks.filter((d) => d.officeId === officeId && d.isActive);
  const team = office.departments.find(d => leadsTeam(user, d));
  const city = office.offices.find((o) => o.id === officeId)?.city ?? "";
  const deskParam = typeof params.desk === "string" && desks.some((d) => d.id === params.desk) ? params.desk : null;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        title={`Рабочие места · ${city}`}
        description="Выберите день и время, найдите стол и пригласите коллегу сесть рядом."
        actions={
          <Button asChild variant="outline">
            <Link href="/desks/qr">
              <QrCode /> QR-коды мест
            </Link>
          </Button>
        }
      />
      {team && <TeamShift key={officeId} team={team.name} days={days} office={officeId}
        people={office.people.filter(p => p.departmentId === team.id && p.id !== user.id).map(p => ({id:p.id,name:p.fullName}))}
        desks={desks.filter(d => teamDesk(team,d)).map(d => ({id:d.id,name:d.label+" · "+d.floorLevel+" этаж"}))}
        date={dateKey} bookings={bookings} />}
      <DeskBoard
        key={dateKey + officeId + deskParam + initial.from + initial.to}
        initial={initial}
        desks={desks}
        bookings={bookings}
        mine={mine}
        dateKey={dateKey}
        days={days}
        now={now}
        initialDeskId={deskParam}
      />
    </div>
  );
}
