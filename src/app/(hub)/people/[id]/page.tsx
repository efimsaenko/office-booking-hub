import { requestTime } from "@/server/request-time";
import type { Metadata } from "next";
import { ArrowLeft, CalendarPlus, Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { CONTACT_ROLES } from "@/domain/catalog";
import { WEEKDAY_SHORT } from "@/domain/recurrence";
import { plural } from "@/domain/text";
import { addDaysKey, atLocal, DAY, formatRange, localDateKey, minutesToLabel, todayKey, weekdayOf } from "@/domain/time";
import { OpenBookingButton } from "@/features/booking/open-booking-button";
import { AppointmentBooker } from "@/features/directory/appointment-booker";
import { PersonAvatar } from "@/features/directory/person-avatar";
import { Panel } from "@/features/shell/panel";
import { getUserBookings } from "@/server/queries/bookings";
import { getContactsForDepartment, getOfficeHours } from "@/server/queries/directory";
import { getOfficeData, getTopics } from "@/server/queries/office";
import { requireUser } from "@/server/session";

export async function generateMetadata({ params }: PageProps<"/people/[id]">): Promise<Metadata> {
  const { id } = await params;
  const office = await getOfficeData();
  return { title: office.people.find((p) => p.id === id)?.fullName ?? "Сотрудник" };
}

export default async function PersonPage({ params, searchParams }: PageProps<"/people/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const office = await getOfficeData();
  const person = office.people.find((p) => p.id === id);
  if (!person) notFound();

  const now = requestTime();
  const today = todayKey(now);
  const [hours, allTopics, schedule, contacts] = await Promise.all([
    getOfficeHours(person.id),
    getTopics(),
    getUserBookings(person.id, { start: atLocal(today, 0), end: atLocal(addDaysKey(today, 1), 0) }),
    getContactsForDepartment(person.departmentId),
  ]);
  const contactPeople = contacts
    .map((c) => ({ role: c.role, person: office.people.find((p) => p.id === c.employeeId) }))
    .filter((c): c is { role: typeof c.role; person: NonNullable<typeof c.person> } => Boolean(c.person));
  const myHr = contactPeople.find((c) => c.role === "hrbp")?.person;
  const dept = office.departments.find((d) => d.id === person.departmentId);
  const floor = office.floors.find((f) => f.id === person.floorId);
  const manager = person.managerId ? office.people.find((p) => p.id === person.managerId) : null;
  const reports = office.people.filter((p) => p.managerId === person.id);
  const topics = allTopics.filter((t) => person.roles.includes(t.role) && t.canBook);
  const workdays = Array.from({ length: 21 }, (_, i) => addDaysKey(today, i))
    .filter((key) => hours.some((h) => h.weekday === weekdayOf(key)))
    .filter((key) => key > today || hours.some((h) => h.weekday === weekdayOf(key) && atLocal(key, h.endMin) > now))
    .slice(0, 8);
  const todayMeetings = schedule.filter((b) => b.status === "confirmed" && localDateKey(b.start) === today);
  const isMe = person.id === user.id;
  const tenureDays = Math.round((now - atLocal(person.hiredAt, 0)) / DAY);
  const tenure =
    tenureDays < 60
      ? `в компании ${tenureDays} ${plural(tenureDays, ["день", "дня", "дней"])}`
      : `в компании ${Math.max(1, Math.round(tenureDays / 365))} ${plural(Math.max(1, Math.round(tenureDays / 365)), ["год", "года", "лет"])}`;
  const initialTopic = typeof sp.topic === "string" ? sp.topic : null;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Link href="/people" className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Люди и отделы
      </Link>

      <section className="grid gap-5 rounded-[2rem] bg-surface p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="flex flex-wrap items-start gap-5">
          <PersonAvatar person={person} size="xl" />
          <div className="min-w-0 space-y-1.5">
            <h1 className="text-3xl font-bold sm:text-4xl">{person.fullName}</h1>
            <p className="text-lg text-foreground/80">{person.position}</p>
            {dept && (
              <Link href={`/departments/${dept.id}`} className="inline-flex items-center gap-2 font-semibold hover:underline">
                <span className="size-2.5 rounded-full" style={{ backgroundColor: dept.color }} /> {dept.name}
              </Link>
            )}
            <p className="text-sm text-muted-foreground">{tenure}</p>
            {person.roles.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {person.roles.map((r) => (
                  <span key={r} className="rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-accent-foreground">
                    {CONTACT_ROLES[r].label}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-start gap-2 lg:flex-col lg:items-stretch">
          <Button variant="outline" asChild>
            <Link href={`/map?focus=person:${person.id}`}><MapPin /> {floor?.name}, на карте</Link>
          </Button>
          {!isMe && (
            <OpenBookingButton variant="outline" prefill={{ participantIds: [person.id] }}>
              <CalendarPlus /> Пригласить на встречу
            </OpenBookingButton>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          {isMe && myHr && myHr.id !== person.id && (
            <section
              aria-labelledby="my-hr"
              className="rounded-[1.75rem] border-2 border-[#db2777]/30 bg-[#db2777]/5 p-5 sm:p-6"
            >
              <h2 id="my-hr" className="text-lg font-bold">Мой HR</h2>
              <p className="text-sm text-muted-foreground">HR бизнес-партнёр, закреплённый за вашим отделом</p>
              <div className="mt-4 flex flex-wrap items-center gap-4">
                <PersonAvatar person={myHr} size="lg" className="ring-4 ring-[#db2777]/40" />
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-bold">{myHr.fullName}</p>
                  <p className="text-sm text-muted-foreground">{CONTACT_ROLES.hrbp.hint}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button asChild>
                    <Link href={`/people/${myHr.id}#book`}><CalendarPlus /> Записаться</Link>
                  </Button>
                  <Button variant="outline" asChild>
                    <Link href={`/map?focus=person:${myHr.id}&route=1`}><MapPin /> Как дойти</Link>
                  </Button>
                </div>
              </div>
              <ul className="mt-4 grid grid-cols-1 gap-1 border-t pt-3 sm:grid-cols-2">
                {contactPeople
                  .filter((c) => c.role !== "hrbp" && c.person.id !== person.id)
                  .map((c) => (
                    <li key={c.role}>
                      <Link href={`/people/${c.person.id}`} className="flex items-center gap-2 rounded-xl p-1.5 text-sm hover:bg-card">
                        <PersonAvatar person={c.person} size="xs" />
                        <span className="min-w-0 truncate">
                          <span className="font-semibold">{CONTACT_ROLES[c.role].short}:</span> {c.person.fullName}
                        </span>
                      </Link>
                    </li>
                  ))}
              </ul>
            </section>
          )}
          {hours.length > 0 && !isMe && (
            <section id="book" className="scroll-mt-24">
              <Panel
                title="Записаться на встречу"
                description={`${person.fullName} · часы приёма: ${[...new Set(hours.map((h) => h.weekday))].sort().map((d) => WEEKDAY_SHORT[d - 1]).join(", ")} · ${hours.map((h) => `${minutesToLabel(h.startMin)}–${minutesToLabel(h.endMin)}`).filter((v, i, a) => a.indexOf(v) === i).join(", ")}`}
                className="border-brand/30"
              >
                <AppointmentBooker host={person} topics={topics} workdays={workdays} initialTopicId={initialTopic} />
              </Panel>
            </section>
          )}
          {person.about && (
            <Panel title="О себе">
              <p className="text-foreground/85">{person.about}</p>
            </Panel>
          )}
          <Panel title="Сегодня" description={isMe ? "Ваше расписание" : "Когда удобно подойти: встречи на сегодня"}>
            {todayMeetings.length === 0 ? (
              <p className="text-sm text-muted-foreground">Встреч нет — скорее всего, на рабочем месте</p>
            ) : (
              <ul className="space-y-1.5">
                {todayMeetings.map((b) => (
                  <li key={b.id} className="flex items-center gap-3 rounded-xl bg-surface px-3 py-2 text-sm">
                    <Clock className="size-4 text-muted-foreground" />
                    <span className="w-24 font-semibold tabular">{formatRange(b.start, b.end)}</span>
                    <span className="truncate">{b.title}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-5">
          <Panel title="Как связаться">
            <ul className="space-y-3 text-sm">
              <li className="flex items-center gap-3"><Mail className="size-4 text-muted-foreground" /><a href={`mailto:${person.email}`} className="font-medium hover:underline">{person.email}</a></li>
              <li className="flex items-center gap-3"><Phone className="size-4 text-muted-foreground" /><span className="font-medium">{person.phone}</span></li>
              <li className="flex items-center gap-3"><MessageCircle className="size-4 text-muted-foreground" /><span className="font-medium">{person.telegram}</span></li>
            </ul>
          </Panel>
          {(manager || reports.length > 0) && (
            <Panel title="Команда">
              <ul className="space-y-1">
                {manager && <TeamRow person={manager} label="Руководитель" />}
                {reports.slice(0, 8).map((p) => <TeamRow key={p.id} person={p} label={p.position} />)}
              </ul>
              {reports.length > 8 && <p className="mt-2 text-xs text-muted-foreground">и ещё {reports.length - 8}</p>}
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}

function TeamRow({ person, label }: { person: { id: string; fullName: string; avatarHue: number }; label: string }) {
  return (
    <li>
      <Link href={`/people/${person.id}`} className="flex items-center gap-2.5 rounded-xl p-1.5 hover:bg-surface">
        <PersonAvatar person={person} size="sm" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{person.fullName}</span>
          <span className="block truncate text-xs text-muted-foreground">{label}</span>
        </span>
      </Link>
    </li>
  );
}
