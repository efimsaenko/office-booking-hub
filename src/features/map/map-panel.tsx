"use client";

import {
  ArrowLeft,
  ArrowRight,
  CalendarPlus,
  DoorOpen,
  Footprints,
  HeartHandshake,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  Search,
  Tablet,
  UsersRound,
  X,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CONTACT_ROLES, ROOM_KINDS, type ContactRole } from "@/domain/catalog";
import { normalizeSearch } from "@/domain/text";
import { formatDayShort, formatRange, formatTime } from "@/domain/time";
import { MOSCOW_KITCHEN, moscowRoom } from "@/domain/moscow-floor";
import { SPB_PLACES, isSpbUpperFloor, spbFloor, spbPlace } from "@/domain/spb-floor";
import { cn } from "@/lib/utils";
import { readableShade } from "@/lib/color";
import type { BookingDto, DeskBookingDto, PersonDto, RoomStatusDto } from "@/lib/types";
import { ResourceDialog } from "@/features/office/resource-dialog";
import { CancelRoom, JoinButton, DateShortcuts } from "@/features/booking/room-schedule";
import { todayKey, minutesToLabel } from "@/domain/time";
import { quickBookAction } from "@/server/actions/booking-actions";
import { useBookingUi } from "@/features/booking/booking-provider";
import { EquipmentList, MeetingTypeBadge } from "@/features/booking/meeting-type";
import { AvatarStack, PersonAvatar } from "@/features/directory/person-avatar";
import { PrinterCard } from "@/features/office/printer-card";
import { useOffice } from "@/features/shell/office-context";
import type { MapRoute, MapSelection } from "./floor-svg";

type Props = {
  selection: MapSelection;
  floorId: string;
  now: number;
  statuses: Map<string, RoomStatusDto>;
  todayBookings: BookingDto[];
  personal: BookingDto[];
  plannings: BookingDto[];
  myContacts: { role: string; employeeId: string }[];
  onFocus: (selection: MapSelection) => void;
  onHighlight: (ids: Set<string>) => void;
  /** Брони мест в опенспейсе на сегодня. */
  deskBookings?: DeskBookingDto[];
  /** Маршрут к выбранному объекту, если построен. */
  route?: MapRoute | null;
  onRoute?: () => void;
  onClearRoute?: () => void;
};

/**
 * Боковая панель карты. На большом экране показывает и подробности выбранного объекта;
 * на телефоне и планшете подробности выезжают снизу (см. OfficeMap), а здесь — поиск и обзор этажа.
 */
export function MapPanel(props: Props & { onClearSelection: () => void; showSelection: boolean }) {
  const { selection, showSelection, onClearSelection } = props;
  const details = showSelection && selection;
  const wide = isSpbUpperFloor(props.floorId);
  const back = <Button variant="ghost" size="sm" className="-ml-2" onClick={onClearSelection}>
    <ArrowLeft /> К плану
  </Button>;
  return (
    <aside className={cn("flex flex-col gap-4 rounded-[1.75rem] border bg-card p-5", wide && "xl:grid xl:grid-cols-[minmax(0,1fr)_316px]")} aria-label="Информация на карте">
      <div className={cn("min-w-0 space-y-3", details && "order-last border-t pt-4", wide && "xl:order-last xl:border-t-0 xl:border-l xl:pt-0 xl:pl-4")}>
        {wide && details && back}
        <MapSearch onFocus={props.onFocus} />
        <QuickFinds {...props} />
      </div>
      <div className="min-h-0 min-w-0 flex-1">
        {details ? (
          <div className="space-y-3">
            {!wide && back}
            <SelectionDetails {...props} />
          </div>
        ) : (
          <FloorOverview {...props} />
        )}
      </div>
    </aside>
  );
}

/** Карточка выбранного объекта: переговорка, отдел или сотрудник. */
export function SelectionDetails(props: Props & { compact?: boolean }) {
  const { selection, route, onRoute, onClearRoute, compact = false } = props;
  const [expanded, setExpanded] = useState(false);
  if (!selection) return null;
  const card =
    selection.kind === "kitchen" ? <KitchenCard /> : selection.kind === "place" ? (
      <SpbPlaceCard id={selection.id} />
    ) : selection.kind === "room" ? (
      <RoomCard roomId={selection.id} {...props} />
    ) : selection.kind === "department" ? (
      <DepartmentCard departmentId={selection.id} {...props} />
    ) : selection.kind === "person" ? (
      <PersonCard personId={selection.id} {...props} />
    ) : selection.kind === "desk" ? (
      <DeskMapDetails deskId={selection.id} bookings={props.deskBookings ?? []} />
    ) : (
      <PrinterDetails printerId={selection.id} />
    );
  // На телефоне нижняя карточка не должна закрывать линию маршрута: оставляем шаги, подробности — по кнопке
  const collapseCard = compact && Boolean(route) && !expanded;
  const wide = !compact && isSpbUpperFloor(props.floorId);
  return (
    <div className={wide ? "grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(240px,34%)] xl:[&>:first-child]:order-last" : "space-y-4"}>
      {onRoute && (selection.kind !== "department" || spbFloor(props.floorId)) &&
        <RouteBox floorId={props.floorId} route={route ?? null} onRoute={onRoute} onClear={onClearRoute} />}
      {collapseCard ? (
        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => setExpanded(true)}>
          Подробнее о месте
        </Button>
      ) : (
        card
      )}
    </div>
  );
}

function KitchenCard() {
  return (
    <article className="space-y-3">
      <h2 className="text-2xl font-bold">Кухня</h2>
      <p className="text-sm text-muted-foreground">Справа по коридору, напротив зоны печати.</p>
      <dl className="space-y-3 rounded-2xl bg-surface p-4 text-sm">
        <div><dt className="font-semibold">На кухне</dt><dd>Печенье, чай, кофе и питьевая вода.</dd></div>
        <div><dt className="font-semibold">Доставка завтраков</dt><dd>{MOSCOW_KITCHEN.breakfast} · демо-расписание.</dd></div>
        <div><dt className="font-semibold">Где искать</dt><dd>Завтраки и печенье на общей стойке, чашки в шкафу у кофемашины.</dd></div>
      </dl>
    </article>
  );
}

function SpbPlaceCard({ id }: { id: string }) {
  const place = spbPlace(id);
  if (!place) return null;
  return (
    <article className="space-y-3">
      <h2 className="text-2xl font-bold">{place.name}</h2>
      <p className="text-sm text-muted-foreground">{place.description}</p>
      {place.kind === "massage" && <ResourceDialog id={id} massage />}
      {place.provisions && <dl className="space-y-3 rounded-2xl bg-surface p-4 text-sm">
        <div><dt className="font-semibold">На кухне</dt><dd>{place.provisions}</dd></div>
        {place.breakfast && <div><dt className="font-semibold">Доставка завтраков</dt><dd>{place.breakfast}</dd></div>}
      </dl>}
    </article>
  );
}

/** «Как пройти»: кнопка, а после нажатия — шаги словами, метры и минуты; линия — на плане. */
function RouteBox({ floorId, route, onRoute, onClear }: { floorId: string; route: MapRoute | null; onRoute: () => void; onClear?: () => void }) {
  const { me, floorsById } = useOffice();
  const fromEntrance = Boolean(floorsById.get(floorId)?.layout.start);
  if (!route) {
    return (
      <Button variant="outline" className="w-full" onClick={onRoute}>
        <Footprints /> {fromEntrance ? "Как пройти от входа" : "Как пройти от лифтов"}
      </Button>
    );
  }
  const target = floorsById.get(route.floorId);
  const mine = floorsById.get(me.floorId);
  const climb =
    target && mine && target.officeId === mine.officeId && target.level !== mine.level
      ? `${target.level > mine.level ? "Поднимитесь" : "Спуститесь"} на лифте на ${target.level} этаж`
      : null;
  const steps = climb ? [climb, ...route.steps] : route.steps;
  return (
    <section aria-label="Маршрут" className="rounded-2xl border border-brand/30 bg-brand-soft/40 p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="font-bold">
          <Footprints className="mr-1.5 inline size-4 text-brand-text" aria-hidden="true" />
          {fromEntrance ? "Маршрут от входа" : `${route.plan.meters} м · около ${route.plan.minutes} мин пешком`}
        </p>
        {onClear && (
          <Button variant="ghost" size="icon-sm" className="-mt-1 -mr-1" aria-label="Скрыть маршрут" onClick={onClear}>
            <X />
          </Button>
        )}
      </div>
      <ol className="mt-2 space-y-1.5 text-sm">
        {steps.map((step, index) => (
          <li key={index} className="flex gap-2">
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-card text-[11px] font-bold tabular" aria-hidden="true">
              {index + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>
    </section>
  );
}

function DeskMapDetails({ deskId, bookings }: { deskId: string; bookings: DeskBookingDto[] }) {
  const { desksById, floorsById, me } = useOffice();
  const desk = desksById.get(deskId);
  if (!desk) return null;
  const booking = bookings.find((b) => b.deskId === desk.id);

  const state = !booking ? "Свободно сегодня" : bookings.filter(b=>b.deskId===deskId).map(b=> (b.employeeId === me.id ? "Ваша бронь" : "Занято") + " · " + minutesToLabel(b.startMin) + "–" + minutesToLabel(b.endMin)).join(" / ");
  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-semibold text-muted-foreground">
          {desk.zone} · {floorsById.get(desk.floorId)?.name}
        </p>
        <h2 className="text-2xl font-bold">Место {desk.label}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{desk.features.join(" · ")}</p>
      </div>
      <p className="rounded-2xl bg-surface p-3 text-sm font-semibold">{state}</p>
      <ResourceDialog id={desk.id} label="Забронировать или выбрать день" />
    </div>
  );
}

function PrinterDetails({ printerId }: { printerId: string }) {
  const { printersById } = useOffice();
  const printer = printersById.get(printerId);
  if (!printer) return null;
  return (
    <div className="space-y-4">
      <PrinterCard printer={printer} compact />
      {!printer.id.endsWith("-3d") && <p className="rounded-2xl bg-surface p-3 text-sm">
        <Link href="/office" className="font-semibold text-brand-text hover:underline">
          Как сканировать и кто поможет
        </Link>
      </p>}
    </div>
  );
}

function MapSearch({ onFocus }: { onFocus: Props["onFocus"] }) {
  const { people, rooms, departments, departmentsById, officePrinters, activeOffice } = useOffice();
  const [query, setQuery] = useState("");
  const results = useMemo(() => {
    const q = normalizeSearch(query);
    if (q.length < 2) return [];
    const match = (text: string) => normalizeSearch(text).includes(q);
    return [
      ...people.filter((p) => match(`${p.fullName} ${p.position}`)).map((p) => ({ kind: "person" as const, id: p.id, title: p.fullName, hint: `${p.position} · ${departmentsById.get(p.departmentId)?.shortName}` })),
      ...rooms.filter((r) => match(r.name)).map((r) => ({ kind: "room" as const, id: r.id, title: `«${r.name}»`, hint: `Переговорка · ${r.floorLevel} этаж · ${r.capacity} мест` })),
      ...departments.filter((d) => match(`${d.name} ${d.shortName} ${d.askAbout.join(" ")}`)).map((d) => ({ kind: "department" as const, id: d.id, title: d.name, hint: "Отдел" })),
      ...officePrinters.filter((p) => match(`принтер печать сканер ${p.name} ${p.location}`)).map((p) => ({ kind: "printer" as const, id: p.id, title: p.name, hint: `Принтер · ${p.floorLevel} этаж · ${p.location}` })),
      ...(activeOffice.id === "spb" ? SPB_PLACES.filter((place) => match(place.name)).map((place) => ({
        kind: "place" as const, id: place.id, title: place.name, hint: spbFloor(place.floorId)?.name,
      })) : []),
    ].slice(0, 7);
  }, [query, people, rooms, departments, departmentsById, officePrinters, activeOffice.id]);

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Найти человека, отдел или переговорку"
        className="h-11 w-full rounded-full border bg-surface pr-4 pl-10 text-sm outline-none focus:border-brand focus:bg-card"
        aria-label="Поиск по карте"
      />
      {results.length > 0 && (
        <ul className="absolute inset-x-0 top-12 z-20 overflow-hidden rounded-2xl border bg-popover shadow-lg">
          {results.map((r) => (
            <li key={`${r.kind}-${r.id}`}>
              <button
                type="button"
                onClick={() => {
                  onFocus({ kind: r.kind, id: r.id });
                  setQuery("");
                }}
                className="w-full px-4 py-2.5 text-left hover:bg-surface"
              >
                <span className="block text-sm font-semibold">{r.title}</span>
                <span className="block text-xs text-muted-foreground">{r.hint}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function QuickFinds({ myContacts, onFocus, onHighlight, statuses, floorId }: Props) {
  const { me, rooms } = useOffice();
  const hrbp = myContacts.find((c) => c.role === "hrbp")?.employeeId;
  const freeHere = rooms.filter((r) => r.floorId === floorId && (floorId !== "m7" || moscowRoom(r.id)) && statuses.get(r.id)?.state === "free").map((r) => r.id);
  return (
    <div className="flex flex-wrap gap-1.5">
      {hrbp && (
        <Button variant="outline" size="sm" onClick={() => onFocus({ kind: "person", id: hrbp })}>
          <HeartHandshake /> Где мой HR?
        </Button>
      )}
      <Button variant="outline" size="sm" onClick={() => onFocus({ kind: "department", id: me.departmentId })}>
        <UsersRound /> Моя команда
      </Button>
      <Button variant="outline" size="sm" onClick={() => onHighlight(new Set(freeHere))}>
        <DoorOpen /> Свободно на этаже ({freeHere.length})
      </Button>
    </div>
  );
}

function FloorOverview({ floorId, onFocus, statuses }: Props) {
  const { departments, rooms, floorsById, people } = useOffice();
  const floor = floorsById.get(floorId);
  const floorDepts = departments.filter((d) => d.floorId === floorId);
  const floorRooms = rooms.filter((r) => r.floorId === floorId && (floorId !== "m7" || moscowRoom(r.id)));
  const free = floorRooms.filter((r) => statuses.get(r.id)?.state === "free").length;
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold">{floor?.name}</h2>
        <p className="text-sm text-muted-foreground">
          {floorDepts.length} отделов · {people.filter((p) => p.floorId === floorId).length} человек · свободно {free} из {floorRooms.length} переговорок
        </p>
      </div>
      <p className="rounded-2xl bg-surface p-3 text-sm text-muted-foreground">
        Выберите переговорную, сотрудника или зону отдела, чтобы открыть подробности.
      </p>
      <ul className={isSpbUpperFloor(floorId) ? "grid grid-cols-1 gap-1.5 md:grid-cols-2 2xl:grid-cols-3" : "space-y-1.5"}>
        {floorDepts.map((d) => (
          <li className="min-w-0" key={d.id}>
            <button type="button" onClick={() => onFocus({ kind: "department", id: d.id })} className="group flex w-full items-center gap-3 rounded-2xl p-2 text-left hover:bg-surface">
              <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: d.color }} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{d.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{d.askAbout.slice(0, 2).join(" · ")}</span>
              </span>
              <ArrowRight className="size-4 text-muted-foreground group-hover:text-foreground" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RoomCard({ roomId, statuses, todayBookings, personal, now }: Props & { roomId: string }) {
  const { roomsById, peopleById, me } = useOffice();
  const { openBooking, openDetails } = useBookingUi();
  const [pending, startTransition] = useTransition();
  const room = roomsById.get(roomId);
  if (!room) return null;
  const status = statuses.get(roomId);
  const schedule = todayBookings.filter((b) => b.roomId === roomId).sort((a, b) => a.start - b.start);
  const current = status?.current;

  const quick = (minutes: 15 | 30 | 60) =>
    startTransition(async () => {
      const result = await quickBookAction({ roomId, minutes, source: "map" });
      if (result.ok) toast.success(result.message);
      else toast.error(result.error, { description: result.details?.join("\n") });
    });

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold text-muted-foreground uppercase">{ROOM_KINDS[room.kind]} · {room.floorLevel} этаж</p>
        <h2 className="text-2xl font-bold">«{room.name}»</h2>
        <p className="text-sm text-muted-foreground">{room.description}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="font-semibold">до {room.capacity} человек</span>
          <EquipmentList equipment={room.equipment} />
        </div>
      </div>

      {status && (
        <div
          className="rounded-2xl p-3 text-sm"
          style={{ backgroundColor: `color-mix(in oklab, var(--status-${status.state}) 12%, transparent)` }}
        >
          <p className="font-bold" style={{ color: `color-mix(in oklab, var(--status-${status.state}) 75%, black)` }}>
            {status.state === "busy"
              ? `Занята до ${status.busyUntil ? formatTime(status.busyUntil) : "—"}`
              : status.freeUntil
                ? `Свободна до ${formatTime(status.freeUntil)}`
                : "Свободна до конца дня"}
          </p>
          {current && (
            <button type="button" onClick={() => openDetails(current)} className="mt-1 text-left hover:underline">
              Сейчас: «{current.title}» · {peopleById.get(current.organizerId)?.fullName}
            </button>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {status?.state !== "busy" && (
          <Button disabled={pending} onClick={() => quick(30)}>
            {pending ? <Loader2 className="animate-spin" /> : <Zap />} Занять сейчас · 30 мин
          </Button>
        )}
        <Button variant="outline" onClick={() => openBooking({ roomId, source: "map" })}>
          <CalendarPlus /> Забронировать
        </Button>
        <Button variant="ghost" asChild>
          <Link href={`/kiosk/${roomId}`} target="_blank">
            <Tablet /> Экран у двери
          </Link>
        </Button>
      </div>

      {personal.filter(b=>b.roomId===roomId).map(b=><div key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-brand-soft p-3 text-sm">
        <div><strong>Ваша бронь · {formatDayShort(b.start)} · {formatRange(b.start,b.end)}</strong><p>{b.title}</p></div>
        <CancelRoom id={b.id}/>
      </div>)}
      <DateShortcuts date={todayKey(now)} change={dateKey => openBooking({ roomId, dateKey, source:"map", ...(dateKey !== todayKey(now) ? {startMin:600,endMin:660} : {}) })} />
      <section>
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Расписание на сегодня</h3>
        {schedule.length === 0 ? (
          <p className="text-sm text-muted-foreground">Встреч нет</p>
        ) : (
          <ul className="space-y-1.5">
            {schedule.map((b) => (
              <li key={b.id}>
                <button
                  type="button"
                  onClick={() => openDetails(b)}
                  className={`flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-surface ${b.end <= now ? "text-muted-foreground" : ""}`}
                >
                  <span className="w-24 shrink-0 text-xs font-semibold tabular">{formatRange(b.start, b.end)}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{b.title}</span>
                    <MeetingTypeBadge typeId={b.typeId} className="mt-0.5 px-1.5 py-0 text-[10px]" />
                  </span>
                </button>
                {b.end > now && b.organizerId === me.id && <CancelRoom id={b.id} />}
                {b.end > now && !b.participantIds.includes(me.id) && <JoinButton id={b.id} />}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function DepartmentCard({ departmentId, plannings, onFocus }: Props & { departmentId: string }) {
  const { departmentsById, peopleById, people, me } = useOffice();
  const { openDetails } = useBookingUi();
  const dept = departmentsById.get(departmentId);
  if (!dept) return null;
  const members = people.filter((p) => p.departmentId === dept.id);
  const head = dept.headId ? peopleById.get(dept.headId) : null;
  const specialists = members.filter((p) => p.roles.length > 0);
  const seen = new Set<string>();
  const deptPlannings = plannings.filter((b) => {
    if (b.departmentId !== dept.id || seen.has(b.seriesId ?? b.id)) return false;
    seen.add(b.seriesId ?? b.id);
    return true;
  });

  return (
    <div className="space-y-4">
      <div>
        <p className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase">
          <span className="size-2.5 rounded-full" style={{ backgroundColor: dept.color }} /> Отдел
          {dept.id === me.departmentId && <span className="rounded-full bg-accent px-1.5 text-[10px] text-accent-foreground">ваш</span>}
        </p>
        <h2 className="text-2xl font-bold">{dept.name}</h2>
        <p className="mt-1 text-sm text-foreground/80">{dept.description}</p>
      </div>

      <section className="rounded-2xl bg-surface p-3">
        <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">С чем сюда идти</h3>
        <ul className="space-y-1 text-sm">
          {dept.askAbout.map((topic) => (
            <li key={topic} className="flex gap-2"><span className="text-brand-text" aria-hidden="true">•</span>{topic}</li>
          ))}
        </ul>
      </section>

      {specialists.length > 0 && (
        <section>
          <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">К кому обращаться</h3>
          <ul className="space-y-1">
            {specialists.map((p) => (
              <PersonRow key={p.id} person={p} hint={p.roles.map((r) => CONTACT_ROLES[r as ContactRole]?.label).join(", ")} onFocus={onFocus} bookable />
            ))}
          </ul>
        </section>
      )}

      {head && (
        <section>
          <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Руководитель</h3>
          <ul><PersonRow person={head} hint={head.position} onFocus={onFocus} /></ul>
        </section>
      )}

      {deptPlannings.length > 0 && (
        <section>
          <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Планерки отдела</h3>
          <ul className="space-y-1.5">
            {deptPlannings.map((b) => (
              <li key={b.id}>
                <button type="button" onClick={() => openDetails(b)} className="w-full rounded-xl bg-surface p-2.5 text-left text-sm hover:bg-accent">
                  <span className="block font-semibold">{b.title}</span>
                  <span className="block text-xs text-muted-foreground">
                    {b.seriesLabel ?? ""} · след. {formatDayShort(b.start)} {formatRange(b.start, b.end)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex items-center justify-between gap-2">
        <AvatarStack people={members} max={6} size="sm" />
        <span className="text-sm text-muted-foreground">{members.length} человек</span>
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        <Button variant="outline" size="sm" asChild>
          <Link href={`/departments/${dept.id}`}>Страница отдела <ArrowRight /></Link>
        </Button>
        <span className="inline-flex items-center gap-1 text-muted-foreground"><MessageCircle className="size-4" /> {dept.chat}</span>
      </div>
    </div>
  );
}

function PersonCard({ personId, todayBookings, now }: Props & { personId: string }) {
  const { peopleById, departmentsById, roomsById, me } = useOffice();
  const { openBooking } = useBookingUi();
  const person = peopleById.get(personId);
  if (!person) return null;
  const dept = departmentsById.get(person.departmentId);
  const theirs = todayBookings.filter((b) => b.participantIds.includes(person.id)).sort((a, b) => a.start - b.start);
  const current = theirs.find((b) => b.start <= now && now < b.end);
  const next = theirs.find((b) => b.start > now);
  const currentRoom = current?.roomId ? roomsById.get(current.roomId) : null;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <PersonAvatar person={person} size="lg" />
        <div className="min-w-0">
          <h2 className="text-xl font-bold">{person.fullName}{person.id === me.id && " (вы)"}</h2>
          <p className="text-sm text-muted-foreground">{person.position}</p>
          <p className="text-sm font-medium" style={{ color: readableShade(dept?.color ?? "#6b6c70") }}>{dept?.name}</p>
        </div>
      </div>
      {person.roles.length > 0 && (
        <p className="rounded-2xl bg-accent px-3 py-2 text-sm text-accent-foreground">
          <span className="font-semibold">{person.roles.map((r) => CONTACT_ROLES[r].label).join(", ")}:</span>{" "}
          {person.roles.map((r) => CONTACT_ROLES[r].hint).join("; ")}
        </p>
      )}
      <p className="rounded-2xl bg-surface px-3 py-2 text-sm">
        {current
          ? `Сейчас на встрече «${current.title}» до ${formatTime(current.end)}${currentRoom ? ` в «${currentRoom.name}»` : ""}`
          : next
            ? `Свободен(на) до ${formatTime(next.start)} — дальше «${next.title}»`
            : "Сегодня встреч больше нет — скорее всего, на рабочем месте"}
      </p>
      {person.about && <p className="text-sm text-foreground/80">{person.about}</p>}
      <ul className="space-y-1.5 text-sm">
        <li className="flex items-center gap-2"><Mail className="size-4 text-muted-foreground" /><a className="hover:underline" href={`mailto:${person.email}`}>{person.email}</a></li>
        <li className="flex items-center gap-2"><Phone className="size-4 text-muted-foreground" />{person.phone}</li>
        <li className="flex items-center gap-2"><MessageCircle className="size-4 text-muted-foreground" />{person.telegram}</li>
      </ul>
      <div className="flex flex-wrap gap-2">
        {person.roles.length > 0 && person.id !== me.id && (
          <Button asChild>
            <Link href={`/people/${person.id}#book`}><CalendarPlus /> Записаться</Link>
          </Button>
        )}
        {person.id !== me.id && (
          <Button variant="outline" onClick={() => openBooking({ participantIds: [person.id], source: "map" })}>
            Пригласить на встречу
          </Button>
        )}
        <Button variant="ghost" asChild>
          <Link href={`/people/${person.id}`}>Профиль <ArrowRight /></Link>
        </Button>
      </div>
    </div>
  );
}

function PersonRow({ person, hint, onFocus, bookable = false }: { person: PersonDto; hint: string; onFocus: Props["onFocus"]; bookable?: boolean }) {
  return (
    <li className="flex items-center gap-2.5 rounded-2xl p-1.5 hover:bg-surface">
      <button type="button" onClick={() => onFocus({ kind: "person", id: person.id })} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
        <PersonAvatar person={person} size="sm" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{person.fullName}</span>
          <span className="block truncate text-xs text-muted-foreground">{hint}</span>
        </span>
      </button>
      {bookable && (
        <Button size="xs" variant="outline" asChild>
          <Link href={`/people/${person.id}#book`}>Записаться</Link>
        </Button>
      )}
    </li>
  );
}
