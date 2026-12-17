"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { atLocal, formatDayLong, localDateKey } from "@/domain/time";
import type { BookingDto } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useBookingUi } from "@/features/booking/booking-provider";
import { useOffice } from "@/features/shell/office-context";
import { MyDay } from "./my-day";

type Tab = "upcoming" | "organizing" | "past" | "cancelled";

const TABS: { id: Tab; label: string }[] = [
  { id: "upcoming", label: "Предстоящие" },
  { id: "organizing", label: "Я организую" },
  { id: "past", label: "Прошедшие" },
  { id: "cancelled", label: "Отменённые и освобождённые" },
];

export function MyMeetings({ bookings, now, focusId }: { bookings: BookingDto[]; now: number; focusId: string | null }) {
  const { me } = useOffice();
  const { openDetails } = useBookingUi();
  const [tab, setTab] = useState<Tab>("upcoming");
  const opened = useRef(false);

  useEffect(() => {
    if (opened.current || !focusId) return;
    const target = bookings.find((b) => b.id === focusId);
    if (target) {
      opened.current = true;
      openDetails(target);
    }
  }, [focusId, bookings, openDetails]);

  const list = useMemo(() => {
    const confirmed = bookings.filter((b) => b.status === "confirmed");
    switch (tab) {
      case "upcoming":
        return confirmed.filter((b) => b.end > now);
      case "organizing":
        return confirmed.filter((b) => b.end > now && b.organizerId === me.id);
      case "past":
        return confirmed.filter((b) => b.end <= now).reverse();
      case "cancelled":
        return bookings.filter((b) => b.status !== "confirmed").reverse();
    }
  }, [bookings, tab, now, me.id]);

  const groups = useMemo(() => {
    const map = new Map<string, BookingDto[]>();
    for (const b of list) {
      const key = localDateKey(b.start);
      map.set(key, [...(map.get(key) ?? []), b]);
    }
    return [...map.entries()];
  }, [list]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1.5" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-semibold transition-colors",
              tab === t.id ? "bg-foreground text-background" : "bg-surface text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {groups.length === 0 && <p className="rounded-3xl bg-surface p-10 text-center text-muted-foreground">Здесь пока пусто</p>}
      {groups.map(([day, items]) => (
        <section key={day}>
          <h2 className="mb-2 text-sm font-bold text-muted-foreground first-letter:uppercase">{formatDayLong(atLocal(day, 12 * 60))}</h2>
          <MyDay bookings={items} now={now} todayKey={day} />
        </section>
      ))}
    </div>
  );
}
