"use client";

import { CheckCircle2, MapPin } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { canCheckIn } from "@/domain/booking-rules";
import { meetingType } from "@/domain/catalog";
import { formatDayShort, formatRange, localDateKey } from "@/domain/time";
import type { BookingDto } from "@/lib/types";
import { readableShade } from "@/lib/color";
import { cn } from "@/lib/utils";
import { checkInAction } from "@/server/actions/booking-actions";
import { useBookingUi } from "@/features/booking/booking-provider";
import { MeetingTypeIcon } from "@/features/booking/meeting-type";
import { useOffice } from "@/features/shell/office-context";

/** Мои встречи: сегодня крупно, ближайшие дни — компактно. Клик — карточка встречи. */
export function MyDay({ bookings, now, todayKey }: { bookings: BookingDto[]; now: number; todayKey: string }) {
  const { openDetails } = useBookingUi();
  const { roomsById, me } = useOffice();
  const [pending, startTransition] = useTransition();

  if (bookings.length === 0) {
    return (
      <p className="rounded-2xl bg-surface p-6 text-center text-sm text-muted-foreground">
        Встреч нет — самое время сфокусироваться. Или забронировать переговорку на завтра.
      </p>
    );
  }

  return (
    <ol className="relative space-y-2">
      {bookings.map((b) => {
        const type = meetingType(b.typeId);
        const room = b.roomId ? roomsById.get(b.roomId) : null;
        const isNow = b.start <= now && now < b.end;
        const isPast = b.end <= now;
        const showCheckIn = b.requiresCheckin && canCheckIn(b, now) && b.participantIds.includes(me.id);
        const day = localDateKey(b.start) === todayKey ? null : formatDayShort(b.start);
        return (
          <li key={b.id}>
            <div
              role="button"
              tabIndex={0}
              onClick={() => openDetails(b)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && openDetails(b)}
              className={cn(
                "group flex items-center gap-4 rounded-2xl border bg-card p-3 pr-4 transition-all hover:border-foreground/20 hover:shadow-sm",
                isNow && "border-brand/60 bg-brand-soft/40",
                // прошедшие приглушаем фоном, а не прозрачностью — текст остаётся контрастным (WCAG AA)
                isPast && "border-transparent bg-surface text-muted-foreground",
              )}
            >
              <span className="w-16 shrink-0 text-right">
                {day && <span className="block text-[11px] font-semibold text-muted-foreground uppercase">{day}</span>}
                <span className="block text-sm font-bold tabular">{formatRange(b.start, b.end).split("–")[0]}</span>
                <span className="block text-xs text-muted-foreground tabular">{formatRange(b.start, b.end).split("–")[1]}</span>
              </span>
              <span className="h-10 w-1 shrink-0 rounded-full" style={{ backgroundColor: type.color }} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: readableShade(type.color) }}>
                  <MeetingTypeIcon typeId={b.typeId} className="size-3.5" />
                  {type.label}
                  {isNow && <span className="ml-1 rounded-full bg-primary px-1.5 text-[10px] text-primary-foreground">идёт</span>}
                </span>
                <span className="block truncate font-semibold group-hover:text-brand-text">{b.title}</span>
                <span className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                  <MapPin className="size-3" />
                  {room ? `«${room.name}», ${room.floorLevel} этаж` : "без переговорки"} · {b.participantIds.length} чел.
                </span>
              </span>
              {showCheckIn && (
                <Button
                  size="sm"
                  disabled={pending}
                  onClick={(e) => {
                    e.stopPropagation();
                    startTransition(async () => {
                      const result = await checkInAction({ id: b.id });
                      if (result.ok) toast.success(result.message);
                      else toast.error(result.error);
                    });
                  }}
                >
                  <CheckCircle2 /> Я на месте
                </Button>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
