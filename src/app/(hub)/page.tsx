import { requestTime } from "@/server/request-time";
﻿import type { Metadata } from "next";
import { ArrowRight, Map as MapIcon, Sparkles } from "lucide-react";
import Link from "next/link";
import { PixelField } from "@/components/brand/pixel-field";
import { Button } from "@/components/ui/button";
import { canConfirmDesk } from "@/domain/desks";
import { plural } from "@/domain/text";
import { addDaysKey, atLocal, DAY, formatDayLong, formatTime, localDateKey, minutesOfDay, todayKey } from "@/domain/time";
import type { BookingDto } from "@/lib/types";
import { OpenBookingButton } from "@/features/booking/open-booking-button";
import { DepartmentPlannings } from "@/features/dashboard/department-plannings";
import { FreeNow } from "@/features/dashboard/free-now";
import { MeetingFeedback } from "@/features/dashboard/meeting-feedback";
import { DeskConfirmBanner } from "@/features/office/desk-board";
import { MyDay } from "@/features/dashboard/my-day";
import { MyContacts } from "@/features/directory/my-contacts";
import { Panel } from "@/features/shell/panel";
import { getBookingsBetween, getRoomStatuses, getUserBookings } from "@/server/queries/bookings";
import { getContactsForDepartment } from "@/server/queries/directory";
import { getMyDeskBookings } from "@/server/queries/desks";
import { getPendingFeedback } from "@/server/queries/feedback";
import { getOfficeData, getOfficeScope, indexById, roomsInOffice } from "@/server/queries/office";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Сегодня" };

function greeting(now: number): string {
  const m = minutesOfDay(now);
  if (m < 12 * 60) return "Доброе утро";
  if (m < 18 * 60) return "Добрый день";
  return "Добрый вечер";
}

function uniqueSeries(list: BookingDto[]): BookingDto[] {
  const seen = new Set<string>();
  return list.filter((b) => {
    const key = b.seriesId ?? b.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export default async function TodayPage() {
  const user = await requireUser();
  const now = requestTime();
  const today = todayKey(now);
  const [office, mine, allStatuses, contactRows, upcoming, scope, pendingFeedback, myDesks] = await Promise.all([
    getOfficeData(),
    getUserBookings(user.id, { start: atLocal(today, 0), end: atLocal(addDaysKey(today, 8), 0) }),
    getRoomStatuses(now),
    getContactsForDepartment(user.departmentId),
    getBookingsBetween({ start: now, end: now + 14 * DAY }, user.id, { typeIds: ["planning"] }),
    getOfficeScope(user.floorId),
    getPendingFeedback(user.id, now),
    getMyDeskBookings(user.id, today),
  ]);
  const desksToConfirm = myDesks.filter((b) => canConfirmDesk(b, now));
  const officeRoomIds = new Set(roomsInOffice(office, scope.activeOfficeId).filter((r) => r.isActive).map((r) => r.id));
  const statuses = allStatuses.filter((s) => officeRoomIds.has(s.roomId));
  const city = office.offices.find((o) => o.id === scope.activeOfficeId)?.city ?? "";
  const people = indexById(office.people);
  const department = office.departments.find((d) => d.id === user.departmentId);
  const confirmed = mine.filter((b) => b.status === "confirmed");
  const todayList = confirmed.filter((b) => localDateKey(b.start) === today);
  const laterList = confirmed.filter((b) => localDateKey(b.start) > today).slice(0, Math.max(2, 6 - todayList.length));
  const nextMeeting = todayList.find((b) => b.end > now);
  const plannings = uniqueSeries(
    upcoming.filter(
      (b) => b.typeId === "planning" && (b.departmentId === user.departmentId || b.participantIds.includes(user.id)),
    ),
  ).slice(0, 4);
  const contacts = contactRows
    .map((c) => ({ role: c.role, person: people.get(c.employeeId) }))
    .filter((c): c is { role: typeof c.role; person: NonNullable<typeof c.person> } => Boolean(c.person) && c.person?.id !== user.id);
  const manager = user.managerId ? (people.get(user.managerId) ?? null) : null;
  const hrbp = contacts.find((c) => c.role === "hrbp")?.person;
  const daysInCompany = Math.round((atLocal(today, 0) - atLocal(user.hiredAt, 0)) / DAY);
  const isNewcomer = daysInCompany <= 30;
  const total = Math.max(1, statuses.length);
  const free = statuses.filter((s) => s.state === "free").length;
  const soon = statuses.filter((s) => s.state === "soon").length;
  const busy = statuses.length - free - soon;
  const firstName = user.fullName.split(" ")[0];

  const summary =
    todayList.length === 0
      ? "Сегодня встреч нет."
      : nextMeeting
        ? `Сегодня ${todayList.length} ${plural(todayList.length, ["встреча", "встречи", "встреч"])}. Ближайшая в ${formatTime(nextMeeting.start)} — «${nextMeeting.title}».`
        : `Все встречи на сегодня позади (${todayList.length}).`;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="relative overflow-hidden rounded-[2rem] bg-surface p-6 sm:p-9">
          <PixelField className="absolute -right-3 -bottom-3 w-36 -scale-y-100 opacity-80 sm:w-48" />
          <p className="relative text-sm font-semibold text-muted-foreground first-letter:uppercase">{formatDayLong(now)}</p>
          <h1 className="relative mt-2 text-4xl font-bold tracking-tight sm:text-5xl">
            {greeting(now)}, {firstName}
          </h1>
          <p className="relative mt-3 max-w-xl text-lg text-foreground/75">{summary}</p>
          <div className="relative mt-7 flex flex-wrap gap-2">
            <OpenBookingButton size="lg" className="px-5" />
            <Button variant="outline" size="lg" asChild>
              <Link href="/map">
                <MapIcon /> Карта офиса
              </Link>
            </Button>
          </div>
        </div>

        <div className="flex flex-col rounded-[2rem] border bg-card p-6">
          <p className="text-sm font-semibold text-muted-foreground">Офис прямо сейчас · {city}</p>
          <p className="mt-2 flex items-baseline gap-2">
            <span className="text-6xl font-bold text-brand-text tabular">{free}</span>
            <span className="text-lg font-semibold">из {statuses.length} переговорок свободны</span>
          </p>
          <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-surface" aria-hidden="true">
            <span className="bg-free" style={{ width: `${(free / total) * 100}%` }} />
            <span className="bg-soon" style={{ width: `${(soon / total) * 100}%` }} />
            <span className="bg-busy" style={{ width: `${(busy / total) * 100}%` }} />
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <li className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-free" /> свободно {free}</li>
            <li className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-soon" /> скоро занято {soon}</li>
            <li className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-busy" /> идёт встреча {busy}</li>
          </ul>
          <Link href="/map?layer=rooms" className="mt-auto inline-flex items-center gap-1 pt-6 text-sm font-semibold text-brand-text hover:underline">
            Смотреть на карте <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>

      {isNewcomer && (
        <section className="rounded-[2rem] border border-brand/30 bg-brand-soft/40 p-6">
          <p className="flex items-center gap-2 text-sm font-semibold text-brand-text">
            <Sparkles className="size-4" /> Вы с нами {daysInCompany} {plural(daysInCompany, ["день", "дня", "дней"])} — три шага, чтобы освоиться
          </p>
          <ol className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            <OnboardingStep n={1} title={`Познакомьтесь с HR: ${hrbp?.fullName ?? "ваш HR BP"}`} href={hrbp ? `/people/${hrbp.id}#book` : "/contacts"} cta="Записаться на 30 минут" />
            <OnboardingStep n={2} title={`Найдите свою команду: «${department?.shortName ?? ""}» на карте`} href={`/map?focus=department:${user.departmentId}`} cta="Открыть карту" />
            <OnboardingStep n={3} title="Разберитесь, кто за что отвечает в компании" href="/contacts" cta="К кому обратиться" />
          </ol>
        </section>
      )}

      {desksToConfirm.length > 0 && <DeskConfirmBanner bookings={desksToConfirm} now={now} />}
      {pendingFeedback.length > 0 && <MeetingFeedback meetings={pendingFeedback} />}

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel
          title="Мой день"
          description="Нажмите на встречу — увидите повестку, участников и место на карте"
          action={<Link href="/calendar" className="text-sm font-semibold text-brand-text hover:underline">Календарь</Link>}
        >
          <MyDay bookings={[...todayList, ...laterList]} now={now} todayKey={today} />
        </Panel>
        <Panel
          title="Мои контакты"
          description={`Закреплены за отделом «${department?.shortName ?? ""}»`}
          action={<Link href="/contacts" className="text-sm font-semibold text-brand-text hover:underline">Все вопросы</Link>}
        >
          <MyContacts contacts={contacts} manager={manager} limit={4} />
        </Panel>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title="Планерки моего отдела" description="Что это за встречи, когда и где — чтобы не гадать">
          <DepartmentPlannings plannings={plannings} />
        </Panel>
        <Panel title="Свободно сейчас" description={`${city}: сначала ваш этаж. Один клик — комната ваша на 30 минут`}>
          <FreeNow statuses={statuses} />
        </Panel>
      </section>
    </div>
  );
}

function OnboardingStep({ n, title, href, cta }: { n: number; title: string; href: string; cta: string }) {
  return (
    <li>
      <Link href={href} className="group flex h-full flex-col rounded-2xl bg-card p-4 transition-shadow hover:shadow-md">
        <span className="flex size-7 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{n}</span>
        <span className="mt-3 font-semibold">{title}</span>
        <span className="mt-auto inline-flex items-center gap-1 pt-3 text-sm font-semibold text-brand-text">
          {cta} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      </Link>
    </li>
  );
}
