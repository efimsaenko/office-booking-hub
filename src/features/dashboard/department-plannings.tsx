"use client";

import { Repeat } from "lucide-react";
import { formatDayShort, formatRange } from "@/domain/time";
import type { BookingDto } from "@/lib/types";
import { useBookingUi } from "@/features/booking/booking-provider";
import { useOffice } from "@/features/shell/office-context";

/** Регулярные планерки отдела: что это, когда и где — ответ на «на какую планерку я иду». */
export function DepartmentPlannings({ plannings }: { plannings: BookingDto[] }) {
  const { openDetails } = useBookingUi();
  const { roomsById } = useOffice();

  if (plannings.length === 0) {
    return <p className="text-sm text-muted-foreground">У отдела пока нет регулярных планерок.</p>;
  }

  return (
    <ul className="space-y-2">
      {plannings.map((b) => {
        const room = b.roomId ? roomsById.get(b.roomId) : null;
        return (
          <li key={b.id}>
            <button
              type="button"
              onClick={() => openDetails(b)}
              className="w-full rounded-2xl bg-surface p-3 text-left transition-colors hover:bg-accent"
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-semibold">{b.title}</span>
                <span className="shrink-0 text-xs font-semibold text-brand-text">
                  след. {formatDayShort(b.start)}, {formatRange(b.start, b.end)}
                </span>
              </span>
              {b.seriesLabel && (
                <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                  <Repeat className="size-3" /> {b.seriesLabel}
                  {room && ` · «${room.name}», ${room.floorLevel} этаж`}
                </span>
              )}
              {b.agenda && <span className="mt-1.5 line-clamp-2 block text-sm text-foreground/80">{b.agenda}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
