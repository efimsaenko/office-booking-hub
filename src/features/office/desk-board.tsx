"use client";

import { CheckCircle2, Footprints, Laptop, Monitor, QrCode, UserRound, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { canConfirmDesk, confirmWindow, DESK_STATUS_LABEL } from "@/domain/desks";
import { shortName } from "@/domain/text";
import { atLocal, formatDayShort, formatTime } from "@/domain/time";
import type { DeskBookingDto, DeskDto } from "@/lib/types";
import { cn } from "@/lib/utils";
import { InviteNeighbor, PeriodPicker, ResourceDialog, type Period } from "./resource-dialog";
import { minutesToLabel } from "@/domain/time";
import { cancelDeskAction, confirmDeskAction } from "@/server/actions/desk-actions";
import { useOffice } from "@/features/shell/office-context";

type Props = {
  desks: DeskDto[];
  bookings: DeskBookingDto[];
  mine: DeskBookingDto[];
  dateKey: string;
  days: { key: string; label: string }[];
  now: number;
  initial: Period;
  initialDeskId: string | null;
};

const dayLabel = (dateKey: string) => formatDayShort(atLocal(dateKey, 12 * 60));

type Run = (action: () => Promise<{ ok: true; message?: string } | { ok: false; error: string }>) => void;

function useRun(): [boolean, Run] {
  const [pending, startTransition] = useTransition();
  const run: Run = (action) =>
    startTransition(async () => {
      const result = await action();
      if (result.ok) toast.success(result.message);
      else toast.error(result.error);
    });
  return [pending, run];
}

/** Бронь мест в опенспейсе: выбрать день и место, подтвердить накануне, отметиться по QR на столе. */
export function DeskBoard({ desks, bookings, mine, dateKey, days, now, initialDeskId, initial }: Props) {
  const { me, peopleById, floorsById } = useOffice();
  const [period,setPeriod] = useState(initial);
  const byDesk = new Map(bookings.filter(b=>b.startMin < period.to && b.endMin > period.from).map((b) => [b.deskId, b]));
  const [selectedId, setSelectedId] = useState<string | null>(
    () => initialDeskId ?? desks.find((d) => !byDesk.has(d.id))?.id ?? desks[0]?.id ?? null,
  );
  const details = useRef<HTMLElement>(null);
  // На телефоне карточка места — под всеми зонами: после выбора прокручиваем к ней
  const select = (id: string) => {
    setSelectedId(id);
    if (window.matchMedia("(max-width: 1023px)").matches) details.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const zones = [...Map.groupBy(desks, (d) => `${d.floorId}|${d.zone}`).values()];
  const selected = desks.find((d) => d.id === selectedId) ?? null;
  const free = desks.filter((d) => !byDesk.has(d.id)).length;

  return (
    <div className="space-y-5">
      <nav aria-label="День брони" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {days.map((d) => (
          <Link
            key={d.key}
            href={{ pathname: "/desks", query: { date: d.key, office: desks[0]?.officeId, desk: selected?.id } }}
            aria-current={d.key === dateKey ? "date" : undefined}
            className={cn(
              "shrink-0 rounded-full border px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors",
              d.key === dateKey ? "border-foreground bg-foreground text-background" : "bg-card hover:border-foreground/30",
            )}
          >
            {d.label}
          </Link>
        ))}
      </nav>

      <section className="grid items-center gap-5 rounded-3xl border bg-surface p-5 md:grid-cols-[1fr_2fr]">
        <div><p className="text-sm text-muted-foreground">Свободно на выбранное время</p>
        <p className="my-1 text-3xl font-bold text-brand-text">{free} <span className="text-lg font-normal text-muted-foreground">из {desks.length}</span></p>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand" style={{width:100*free/Math.max(1,desks.length)+"%"}} /></div></div>
        <PeriodPicker value={period} change={setPeriod}/>
      </section>
      <details className="rounded-2xl border px-4 py-3 text-sm"><summary className="cursor-pointer font-semibold">Демо · подтверждение через бота в мессенджере</summary>
        <p className="mt-2">Проект сценария. Каждый сотрудник сможет установить корпоративного бота, связать профиль через единый вход и включить личные уведомления. Для пятницы бот предложит подтвердить или отменить бронь в четверг в 18:00. Если ответа нет, напомнит за час до начала.</p>
        <p className="mt-2">Команда «Свободно на неделю» запросит доступные интервалы через API. После выбора бот ещё раз проверит занятость и создаст настоящую бронь. Сейчас доступны уведомления в хабе. Бот не подключён.</p>
      </details>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <p className="text-sm text-muted-foreground" role="status">
            {dayLabel(dateKey)}: свободно {free} из {desks.length}
          </p>
          {zones.map((zone) => {
            const floor = floorsById.get(zone[0].floorId);
            return (
              <section key={`${zone[0].floorId}-${zone[0].zone}`} aria-label={zone[0].zone} className="rounded-[1.75rem] border bg-card p-5">
                <h2 className="font-bold">
                  {zone[0].zone} <span className="font-normal text-muted-foreground">· {floor?.name}</span>
                </h2>
                <ul className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
                  {zone.map((desk) => {
                    const booking = byDesk.get(desk.id);
                    const isMine = booking?.employeeId === me.id;
                    const owner = booking ? peopleById.get(booking.employeeId) : undefined;
                    return (
                      <li key={desk.id}>
                        <button
                          type="button"
                          onClick={() => select(desk.id)}
                          aria-pressed={desk.id === selectedId}
                          aria-label={`Место ${desk.label}: ${booking ? (isMine ? "ваше" : `занято, ${owner?.fullName ?? ""}`) : "свободно"}`}
                          className={cn(
                            "flex w-full flex-col items-start gap-1 rounded-2xl border-2 p-3 text-left transition-colors",
                            !booking && "border-free/50 bg-free/5 hover:border-free",
                            booking && !isMine && "border-transparent bg-surface",
                            isMine && "border-primary bg-brand-soft",
                            desk.id === selectedId && "ring-2 ring-foreground ring-offset-2 ring-offset-card",
                          )}
                        >
                          <span className="font-bold tabular">{desk.label}</span>
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            {desk.features[0]?.startsWith("Монитор") ? <Monitor className="size-3.5" /> : <Laptop className="size-3.5" />}
                            {desk.features[0]}
                          </span>
                          <span className={cn("text-xs font-semibold", booking ? "text-foreground/80" : "text-brand-text")}>
                            {booking ? (isMine ? "Ваше место" : shortName(owner?.fullName ?? "Занято")) : "Свободно"}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>

        <aside ref={details} className="scroll-mt-20 space-y-4 lg:sticky lg:top-20 lg:self-start" aria-label="Выбранное место и мои брони">
          {selected && <DeskDetails key={selected.id} desk={selected} booking={byDesk.get(selected.id)} dateKey={dateKey} now={now} period={period} />}
          <MyDeskBookings mine={mine} desks={desks} now={now} />
          <p className="rounded-2xl bg-surface p-4 text-sm text-muted-foreground">
            Бронируйте на нужное время до двух недель вперёд. С 18:00 предыдущего рабочего дня нажмите «Приду» в разделе «Мои брони мест» — без подтверждения место освобождается в 10:00. В первые 15 минут брони отсканируйте QR на столе.
          </p>
        </aside>
      </div>
    </div>
  );
}

function DeskDetails({ desk, booking, dateKey, now, period }: { desk: DeskDto; booking?: DeskBookingDto; dateKey: string; now: number; period: Period }) {
  const { me, peopleById, floorsById } = useOffice();
  const isMine = booking?.employeeId === me.id;
  const owner = booking ? peopleById.get(booking.employeeId) : undefined;
  return (
    <section aria-label={`Место ${desk.label}`} className="rounded-[1.75rem] border bg-card p-5">
      <p className="text-sm font-semibold text-muted-foreground">
        {desk.zone} · {floorsById.get(desk.floorId)?.name}
      </p>
      <h2 className="mt-1 text-2xl font-bold">Место {desk.label}</h2>
      <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Оснащение">
        {desk.features.map((f) => (
          <li key={f} className="rounded-full border px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
            {f}
          </li>
        ))}
      </ul>

      <div className="mt-4 space-y-3">
        <ResourceDialog id={desk.id} day={dateKey} initial={period} label={booking ? "Выбрать другое время" : "Забронировать на " + dayLabel(dateKey)} />
        {booking && <p className="text-sm">{minutesToLabel(booking.startMin)}–{minutesToLabel(booking.endMin)}</p>}
        {booking && isMine && <InviteNeighbor booking={booking.id}/>}
        {booking && !isMine && (
          <p className="flex items-center gap-2 rounded-2xl bg-surface p-3 text-sm">
            <UserRound className="size-4 shrink-0" aria-hidden="true" />
            Занято: {owner?.fullName ?? "коллега"} · {DESK_STATUS_LABEL[booking.status].toLowerCase()}
          </p>
        )}
        {booking && isMine && <MyDeskActions booking={booking} now={now} />}
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/map?focus=desk:${desk.id}&route=1`}>
              <Footprints /> Как пройти
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={`/desks/qr#qr-${desk.id}`}>
              <QrCode /> QR места
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

function MyDeskActions({ booking, now }: { booking: DeskBookingDto; now: number }) {
  const [pending, run] = useRun();
  const { opensAt, deadline } = confirmWindow(booking.dateKey);
  const confirmable = canConfirmDesk(booking, now);
  return (
    <div className="space-y-2 rounded-2xl bg-brand-soft/60 p-3 text-sm">
      <p className="font-semibold">Ваше место · {DESK_STATUS_LABEL[booking.status].toLowerCase()}</p>
      {booking.status === "booked" && !confirmable && (
        <p className="text-muted-foreground">
          Подтвердите с {formatDayShort(opensAt)}, {formatTime(opensAt)} до {formatTime(deadline)} в день брони — иначе место освободится.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {confirmable && (
          <Button size="sm" disabled={pending} onClick={() => run(() => confirmDeskAction({ bookingId: booking.id }))}>
            <CheckCircle2 /> Приду
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => cancelDeskAction({ bookingId: booking.id }))}>
          <X /> Отменить бронь
        </Button>
      </div>
    </div>
  );
}

function MyDeskBookings({ mine, desks, now }: { mine: DeskBookingDto[]; desks: DeskDto[]; now: number }) {
  const { desksById, floorsById } = useOffice();
  return (
    <section aria-labelledby="my-desks-title" className="rounded-[1.75rem] border bg-card p-5">
      <h2 id="my-desks-title" className="font-bold">Мои брони мест</h2>
      {mine.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">Пока нет. Выберите день и свободное место.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {mine.map((b) => {
            const desk = desksById.get(b.deskId) ?? desks.find((d) => d.id === b.deskId);
            return (
              <li key={b.id} className="space-y-2">
                <Link href={`/desks?date=${b.dateKey}&desk=${b.deskId}&from=${b.startMin}&to=${b.endMin}`} className="block rounded-2xl p-1 hover:bg-surface">
                  <span className="block font-semibold">
                    {dayLabel(b.dateKey)} · место {desk?.label} · {minutesToLabel(b.startMin)}–{minutesToLabel(b.endMin)}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {desk?.zone}, {desk ? floorsById.get(desk.floorId)?.name : ""} · {DESK_STATUS_LABEL[b.status].toLowerCase()}
                  </span>
                </Link>
                <Link className="text-sm font-semibold text-brand-text underline" href={`/map?focus=desk:${b.deskId}`}>Найти место на карте</Link>
                <MyDeskActions booking={b} now={now} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** На главной: «Подтвердите, что придёте» — пока открыто окно подтверждения брони места. */
export function DeskConfirmBanner({ bookings, now }: { bookings: DeskBookingDto[]; now: number }) {
  const { desksById } = useOffice();
  return (
    <section aria-labelledby="desk-confirm-title" className="rounded-[1.75rem] border border-soon/60 bg-soon/10 p-5 sm:p-6">
      <h2 id="desk-confirm-title" className="text-lg font-bold">Подтвердите, что придёте</h2>
      <p className="mt-1 text-sm text-muted-foreground">Без подтверждения место освободится в 10:00 — его займут коллеги.</p>
      <ul className="mt-3 space-y-3">
        {bookings.map((b) => {
          const desk = desksById.get(b.deskId);
          return (
            <li key={b.id} className="space-y-2">
              <p className="font-semibold">
                {dayLabel(b.dateKey)} · место {desk?.label} · {desk?.zone}
              </p>
              <MyDeskActions booking={b} now={now} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
