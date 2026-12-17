"use client";

import {
  CalendarPlus,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Repeat,
  Square,
  TimerReset,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { JoinButton } from "./room-schedule";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { canCheckIn } from "@/domain/booking-rules";
import { meetingType } from "@/domain/catalog";
import { formatDayLong, formatRange, formatTime } from "@/domain/time";
import type { ActionResult, BookingDto } from "@/lib/types";
import {
  cancelBookingAction,
  checkInAction,
  endNowAction,
  extendBookingAction,
} from "@/server/actions/booking-actions";
import { PersonAvatar } from "@/features/directory/person-avatar";
import { useOffice } from "@/features/shell/office-context";
import { EquipmentList, MeetingTypeBadge } from "./meeting-type";

const STATUS_LABEL: Record<string, string> = {
  cancelled: "Встреча отменена",
  released: "Бронь освобождена: никто не отметился",
};

export function BookingDetailsSheet({ booking, onClose }: { booking: BookingDto | null; onClose: () => void }) {
  return (
    <Sheet open={Boolean(booking)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto sm:max-w-md">
        {booking && <Details booking={booking} onDone={onClose} />}
      </SheetContent>
    </Sheet>
  );
}

function Details({ booking, onDone }: { booking: BookingDto; onDone: () => void }) {
  const { me, peopleById, roomsById, departmentsById, topics } = useOffice();
  const [pending, startTransition] = useTransition();
  const [askSeries, setAskSeries] = useState(false);
  const [now,setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const type = meetingType(booking.typeId);
  const room = booking.roomId ? roomsById.get(booking.roomId) : null;
  const organizer = peopleById.get(booking.organizerId);
  const host = booking.hostId ? peopleById.get(booking.hostId) : null;
  const department = booking.departmentId ? departmentsById.get(booking.departmentId) : null;
  const topic = booking.topicId ? topics.find((t) => t.id === booking.topicId) : null;
  const participants = booking.participantIds.map((id) => peopleById.get(id)).filter((p) => p !== undefined);
  const canManage = booking.organizerId === me.id || booking.hostId === me.id || me.appRole === "admin";
  const isMine = canManage || booking.participantIds.includes(me.id);
  const ongoing = booking.start <= now && now < booking.end;
  const active = booking.status === "confirmed" && booking.end > now;

  const run = (action: () => Promise<ActionResult<unknown>>) =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error, { description: result.details?.join("\n") });
        return;
      }
      toast.success(result.message ?? "Готово");
      onDone();
    });

  const ownerLine =
    booking.typeId === "planning" && department
      ? `Планерка отдела «${department.shortName}»`
      : department
        ? `Встреча отдела «${department.shortName}»`
        : null;

  return (
    <>
      <SheetHeader className="gap-3 border-b pb-5">
        <div className="flex flex-wrap items-center gap-2">
          <MeetingTypeBadge typeId={booking.typeId} />
          {ownerLine && <span className="text-xs font-medium text-muted-foreground">{ownerLine}</span>}
        </div>
        <SheetTitle className="text-2xl leading-tight font-bold">{booking.title}</SheetTitle>
        <SheetDescription className="rounded-2xl bg-surface p-3 text-sm text-foreground/80">
          <span className="font-semibold text-foreground">{type.label}</span> — {type.description.toLowerCase()}
          {topic && <span className="mt-1 block">Тема: {topic.title}</span>}
        </SheetDescription>
        {booking.status !== "confirmed" && (
          <p className="flex items-center gap-1.5 text-sm font-semibold text-destructive">
            <XCircle className="size-4" /> {STATUS_LABEL[booking.status]}
          </p>
        )}
      </SheetHeader>

      <div className="space-y-5 p-4">
        <InfoRow icon={<Clock />} title={`${formatDayLong(booking.start)}, ${formatRange(booking.start, booking.end)}`}>
          {booking.seriesLabel && (
            <span className="inline-flex items-center gap-1">
              <Repeat className="size-3.5" /> {booking.seriesLabel}
            </span>
          )}
        </InfoRow>

        <InfoRow
          icon={<MapPin />}
          title={room ? `«${room.name}», ${room.floorLevel} этаж` : booking.typeId === "consultation" ? "У рабочего места специалиста" : "Без переговорки"}
        >
          {room && (
            <span className="space-y-1">
              <EquipmentList equipment={room.equipment} />
              <Link href={`/map?focus=room:${room.id}`} className="font-semibold text-brand-text hover:underline" onClick={onDone}>
                Показать на карте →
              </Link>
            </span>
          )}
          {!room && host && (
            <Link href={`/map?focus=person:${host.id}`} className="font-semibold text-brand-text hover:underline" onClick={onDone}>
              Где сидит {host.fullName.split(" ")[0]} →
            </Link>
          )}
        </InfoRow>

        {booking.requiresCheckin && booking.status === "confirmed" && (
          <p className="flex items-center gap-2 rounded-2xl bg-accent px-3 py-2 text-sm text-accent-foreground">
            <CheckCircle2 className="size-4" />
            {booking.checkedInAt
              ? `Отметка о приходе в ${formatTime(booking.checkedInAt)}`
              : "Отметьтесь у двери или здесь — иначе через 10 минут бронь освободится"}
          </p>
        )}

        {organizer && (
          <section>
            <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Организатор</h3>
            <PersonLine person={organizer} subtitle={organizer.position} onNavigate={onDone} />
          </section>
        )}
        {host && host.id !== organizer?.id && (
          <section>
            <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Специалист</h3>
            <PersonLine person={host} subtitle={host.position} onNavigate={onDone} />
          </section>
        )}

        {booking.agenda && (
          <section>
            <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Повестка</h3>
            <p className="text-sm whitespace-pre-wrap">{booking.agenda}</p>
          </section>
        )}

        <section>
          <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Участники · {participants.length}
          </h3>
          <ul className="space-y-1.5">
            {participants.slice(0, 12).map((p) => (
              <li key={p.id}>
                <PersonLine person={p} subtitle={departmentsById.get(p.departmentId)?.shortName ?? ""} onNavigate={onDone} compact />
              </li>
            ))}
          </ul>
          {participants.length > 12 && (
            <p className="mt-2 text-xs text-muted-foreground">и ещё {participants.length - 12}</p>
          )}
        </section>
      </div>

      <SheetFooter className="border-t">
        {booking.roomId && !booking.participantIds.includes(me.id) && booking.organizerId !== me.id && active && <JoinButton id={booking.id} />}
        {askSeries ? (
          <div className="space-y-2">
            <p className="text-sm font-medium">Отменить только эту встречу или всю серию дальше?</p>
            <div className="flex gap-2">
              <Button variant="outline" disabled={pending} onClick={() => run(() => cancelBookingAction({ id: booking.id, scope: "one" }))}>
                Только эту
              </Button>
              <Button variant="destructive" disabled={pending} onClick={() => run(() => cancelBookingAction({ id: booking.id, scope: "series" }))}>
                Всю серию
              </Button>
              <Button variant="ghost" onClick={() => setAskSeries(false)}>
                Назад
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {isMine && canCheckIn(booking, now) && (
              <Button disabled={pending} onClick={() => run(() => checkInAction({ id: booking.id }))}>
                {pending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Я на месте
              </Button>
            )}
            {canManage && ongoing && booking.status === "confirmed" && (
              <>
                <Button variant="outline" disabled={pending} onClick={() => run(() => extendBookingAction({ id: booking.id, minutes: 15 }))}>
                  <TimerReset /> +15 мин
                </Button>
                <Button variant="outline" disabled={pending} onClick={() => run(() => endNowAction({ id: booking.id }))}>
                  <Square /> Завершить
                </Button>
              </>
            )}
            {booking.status === "confirmed" && (
              <Button variant="outline" asChild>
                <a href={`/api/bookings/${booking.id}/ics`} download>
                  <CalendarPlus /> В календарь
                </a>
              </Button>
            )}
            {canManage && active && (
              <Button
                variant="destructive"
                disabled={pending}
                onClick={() =>
                  booking.seriesId ? setAskSeries(true) : run(() => cancelBookingAction({ id: booking.id, scope: "one" }))
                }
              >
                Отменить
              </Button>
            )}
          </div>
        )}
      </SheetFooter>
    </>
  );
}

function InfoRow({ icon, title, children }: { icon: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 text-muted-foreground [&_svg]:size-5">{icon}</span>
      <div className="min-w-0 space-y-1">
        <p className="font-semibold first-letter:uppercase">{title}</p>
        {children && <div className="text-sm text-muted-foreground">{children}</div>}
      </div>
    </div>
  );
}

function PersonLine({
  person,
  subtitle,
  onNavigate,
  compact = false,
}: {
  person: { id: string; fullName: string; avatarHue: number };
  subtitle: string;
  onNavigate: () => void;
  compact?: boolean;
}) {
  return (
    <Link href={`/people/${person.id}`} onClick={onNavigate} className="group flex items-center gap-2.5 rounded-xl">
      <PersonAvatar person={person} size={compact ? "xs" : "sm"} />
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold group-hover:text-brand-text">{person.fullName}</span>
        {!compact && <span className="block truncate text-xs text-muted-foreground">{subtitle}</span>}
      </span>
      {compact && <span className="ml-auto truncate text-xs text-muted-foreground">{subtitle}</span>}
    </Link>
  );
}
