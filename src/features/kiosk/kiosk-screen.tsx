"use client";

import { CheckCircle2, Loader2, Square, TimerReset, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { LogoMark } from "@/components/brand/logo";
import { CHECKIN } from "@/domain/booking-rules";
import { equipmentLabel, meetingType } from "@/domain/catalog";
import type { RoomStatus } from "@/domain/rooms";
import { formatRange, formatTime, MINUTE } from "@/domain/time";
import type { ActionResult, BookingDto, RoomDto } from "@/lib/types";
import { cn } from "@/lib/utils";
import { checkInAction, endNowAction, extendBookingAction, quickBookAction } from "@/server/actions/booking-actions";

const REFRESH_MS = 20_000;

const STATE_STYLE = {
  free: { label: "Свободна", color: "var(--status-free)" },
  soon: { label: "Скоро встреча", color: "var(--status-soon)" },
  busy: { label: "Занята", color: "var(--status-busy)" },
} as const;

type Props = {
  room: RoomDto;
  bookings: BookingDto[];
  status: RoomStatus<BookingDto>;
  names: Record<string, string>;
  qrDataUri: string | null;
  checkinTarget: BookingDto | null;
  now: number;
  isSignedIn: boolean;
};

/** Экран у двери переговорки: статус виден из коридора, действия — в одно касание. */
export function KioskScreen({ room, bookings, status, names, qrDataUri, checkinTarget, now, isSignedIn }: Props) {
  const router = useRouter();
  const [clock, setClock] = useState(now);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const tick = window.setInterval(() => setClock(Date.now()), 1000);
    const refresh = window.setInterval(() => router.refresh(), REFRESH_MS);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(refresh);
    };
  }, [router]);

  const run = (action: () => Promise<ActionResult<unknown>>) =>
    startTransition(async () => {
      const result = await action();
      if (result.ok) toast.success(result.message ?? "Готово");
      else toast.error(result.error);
      router.refresh();
    });

  const style = STATE_STYLE[status.state];
  const current = status.current;
  const upcoming = bookings.filter((b) => b.end > clock && b.id !== current?.id).slice(0, 4);
  const releaseIn = checkinTarget ? Math.max(0, Math.ceil((checkinTarget.start + CHECKIN.graceAfterMin * MINUTE - clock) / MINUTE)) : null;

  return (
    <main className="flex min-h-dvh flex-col gap-6 p-6 sm:p-10">
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <LogoMark className="size-12" />
          <div>
            <h1 className="text-4xl font-extrabold sm:text-6xl">«{room.name}»</h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 text-lg text-muted-foreground">
              <span>{room.floorLevel} этаж</span>
              <span className="inline-flex items-center gap-1"><Users className="size-5" /> {room.capacity}</span>
              <span>{room.equipment.map(equipmentLabel).join(" · ")}</span>
            </p>
          </div>
        </div>
        <p className="text-5xl font-bold tabular sm:text-7xl" suppressHydrationWarning>
          {formatTime(clock)}
        </p>
      </header>

      <section
        className="relative flex flex-1 flex-col justify-center overflow-hidden rounded-[2.5rem] p-8 sm:p-12"
        style={{ backgroundColor: `color-mix(in oklab, ${style.color} 16%, transparent)`, boxShadow: `inset 0 0 0 3px ${style.color}` }}
      >
        <p className="text-2xl font-bold sm:text-3xl" style={{ color: style.color }}>
          {style.label}
          {status.state !== "busy" && (status.freeUntil ? ` до ${formatTime(status.freeUntil)}` : " до конца дня")}
          {status.state === "busy" && status.busyUntil && ` до ${formatTime(status.busyUntil)}`}
        </p>
        {current ? (
          <>
            <h2 className="mt-3 text-4xl leading-tight font-extrabold sm:text-6xl">{current.title}</h2>
            <p className="mt-3 text-xl text-muted-foreground sm:text-2xl">
              {meetingType(current.typeId).label} · {formatRange(current.start, current.end)} · {names[current.organizerId] ?? ""}
            </p>
          </>
        ) : (
          <h2 className="mt-3 text-4xl font-extrabold sm:text-6xl">Заходите — комната свободна</h2>
        )}

        <div className="mt-10 flex flex-wrap items-end gap-4">
          {status.state !== "busy" &&
            ([15, 30, 60] as const).map((minutes) => (
              <button
                key={minutes}
                type="button"
                disabled={pending}
                onClick={() => run(() => quickBookAction({ roomId: room.id, minutes, source: "kiosk" }))}
                className="rounded-3xl bg-foreground px-8 py-5 text-2xl font-bold text-background transition-transform active:scale-95 disabled:opacity-50"
              >
                {pending ? <Loader2 className="inline size-6 animate-spin" /> : `Занять на ${minutes} мин`}
              </button>
            ))}
          {checkinTarget && (
            <div className="flex flex-wrap items-center gap-5">
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => checkInAction({ id: checkinTarget.id }))}
                className="inline-flex items-center gap-3 rounded-3xl bg-[var(--status-free)] px-8 py-5 text-2xl font-bold text-black transition-transform active:scale-95"
              >
                <CheckCircle2 className="size-7" /> Я на месте
              </button>
              <p className="max-w-xs text-lg text-muted-foreground">
                «{checkinTarget.title}»: если никто не отметится, через {releaseIn} мин комната освободится
              </p>
              {qrDataUri && (
                // eslint-disable-next-line @next/next/no-img-element -- QR генерируется на сервере как data-URI
                <img src={qrDataUri} alt="QR-код для отметки с телефона" className="size-32 rounded-2xl bg-white p-2" />
              )}
            </div>
          )}
          {current && current.checkedInAt && (
            <>
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => extendBookingAction({ id: current.id, minutes: 15 }))}
                className="inline-flex items-center gap-2 rounded-3xl border-2 border-foreground/30 px-6 py-4 text-xl font-bold"
              >
                <TimerReset /> +15 минут
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => endNowAction({ id: current.id }))}
                className="inline-flex items-center gap-2 rounded-3xl border-2 border-foreground/30 px-6 py-4 text-xl font-bold"
              >
                <Square /> Завершить
              </button>
            </>
          )}
        </div>
        {!isSignedIn && (
          <p className="mt-6 text-base text-muted-foreground">Планшет не авторизован: войдите сервисной учёткой, чтобы занимать комнату с экрана.</p>
        )}
      </section>

      <section>
        <h3 className="mb-3 text-lg font-bold text-muted-foreground">Дальше сегодня</h3>
        {upcoming.length === 0 ? (
          <p className="text-xl text-muted-foreground">Встреч больше нет</p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {upcoming.map((b) => (
              <li key={b.id} className={cn("rounded-3xl border p-4")}>
                <p className="text-xl font-bold tabular">{formatRange(b.start, b.end)}</p>
                <p className="mt-1 truncate text-lg">{b.title}</p>
                <p className="text-sm text-muted-foreground">{names[b.organizerId]}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
