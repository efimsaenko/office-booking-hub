import { requestTime } from "@/server/request-time";
import type { Metadata } from "next";
import { ArrowLeft, CalendarPlus, Mail, MapPin, MessageCircle, Repeat } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { CONTACT_ROLES } from "@/domain/catalog";
import { DAY, formatDayShort, formatRange } from "@/domain/time";
import { PersonAvatar } from "@/features/directory/person-avatar";
import { Panel } from "@/features/shell/panel";
import { getBookingsBetween } from "@/server/queries/bookings";
import { getOfficeData, getTopics } from "@/server/queries/office";
import { requireUser } from "@/server/session";

export async function generateMetadata({ params }: PageProps<"/departments/[id]">): Promise<Metadata> {
  const { id } = await params;
  const office = await getOfficeData();
  return { title: office.departments.find((d) => d.id === id)?.name ?? "Отдел" };
}

export default async function DepartmentPage({ params }: PageProps<"/departments/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const office = await getOfficeData();
  const dept = office.departments.find((d) => d.id === id);
  if (!dept) notFound();

  const now = requestTime();
  const [upcoming, topics] = await Promise.all([getBookingsBetween({ start: now, end: now + 14 * DAY }, user.id), getTopics()]);
  const members = office.people.filter((p) => p.departmentId === dept.id);
  const head = dept.headId ? office.people.find((p) => p.id === dept.headId) : null;
  const specialists = members.filter((p) => p.roles.length > 0);
  const served = topics.filter((t) => t.departmentId === dept.id);
  const seen = new Set<string>();
  const plannings = upcoming.filter((b) => {
    const key = b.seriesId ?? b.id;
    if (b.departmentId !== dept.id || !b.seriesId || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const floor = office.floors.find((f) => f.id === dept.floorId);
  const isMine = user.departmentId === dept.id;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Link href="/people" className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Люди и отделы
      </Link>
      <section className="relative overflow-hidden rounded-[2rem] p-6 sm:p-9" style={{ backgroundColor: `${dept.color}14` }}>
        <span className="absolute inset-y-0 left-0 w-2" style={{ backgroundColor: dept.color }} aria-hidden="true" />
        <p className="text-sm font-semibold text-muted-foreground">
          {floor?.name} · {members.length} человек {isMine && "· ваш отдел"}
        </p>
        <h1 className="mt-1 text-3xl font-bold sm:text-5xl">{dept.name}</h1>
        <p className="mt-3 max-w-3xl text-lg text-foreground/80">{dept.description}</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button asChild>
            <Link href={`/map?focus=department:${dept.id}`}><MapPin /> Показать на карте</Link>
          </Button>
          <Button variant="outline" asChild>
            <a href={`mailto:${dept.email}`}><Mail /> {dept.email}</a>
          </Button>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-4 text-sm font-semibold">
            <MessageCircle className="size-4" /> {dept.chat}
          </span>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Panel title="С чем сюда идти">
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {dept.askAbout.map((topic) => (
                <li key={topic} className="rounded-2xl bg-surface px-3 py-2.5 text-sm font-medium">{topic}</li>
              ))}
            </ul>
            {served.length > 0 && (
              <p className="mt-4 text-sm text-muted-foreground">
                Отдел ведёт {served.length} тем в каталоге —{" "}
                <Link href="/contacts" className="font-semibold text-brand-text hover:underline">посмотреть, кто отвечает за ваш отдел</Link>
              </p>
            )}
          </Panel>

          <Panel title="Планерки отдела" description="Регулярные встречи: зачем они и куда идти">
            {plannings.length === 0 ? (
              <p className="text-sm text-muted-foreground">Регулярных встреч нет</p>
            ) : (
              <ul className="space-y-2">
                {plannings.map((b) => {
                  const room = office.rooms.find((r) => r.id === b.roomId);
                  return (
                    <li key={b.id} className="rounded-2xl bg-surface p-4">
                      <p className="font-semibold">{b.title}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                        <Repeat className="size-3" /> {b.seriesLabel} · {room ? `«${room.name}», ${room.floorLevel} этаж` : "онлайн"} · след. {formatDayShort(b.start)}, {formatRange(b.start, b.end)}
                      </p>
                      {b.agenda && <p className="mt-2 text-sm text-foreground/80">{b.agenda}</p>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <Panel title={`Команда · ${members.length}`}>
            <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {members.map((p) => (
                <li key={p.id}>
                  <Link href={`/people/${p.id}`} className="flex items-center gap-2.5 rounded-xl p-1.5 hover:bg-surface">
                    <PersonAvatar person={p} size="sm" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{p.fullName}</span>
                      <span className="block truncate text-xs text-muted-foreground">{p.position}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <div className="space-y-5">
          {head && (
            <Panel title="Руководитель">
              <Link href={`/people/${head.id}`} className="flex items-center gap-3">
                <PersonAvatar person={head} size="lg" />
                <span>
                  <span className="block font-bold hover:underline">{head.fullName}</span>
                  <span className="block text-sm text-muted-foreground">{head.position}</span>
                </span>
              </Link>
            </Panel>
          )}
          {specialists.length > 0 && (
            <Panel title="Принимают вопросы" description="Можно записаться на удобное время">
              <ul className="space-y-2">
                {specialists.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 rounded-2xl bg-surface p-2.5">
                    <PersonAvatar person={p} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{p.fullName}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {p.roles.map((r) => CONTACT_ROLES[r].label).join(", ")}
                      </span>
                    </span>
                    {p.id !== user.id && (
                      <Button size="sm" asChild>
                        <Link href={`/people/${p.id}#book`}><CalendarPlus /> Записаться</Link>
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
