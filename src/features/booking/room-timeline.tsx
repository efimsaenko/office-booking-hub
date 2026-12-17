"use client";

import { ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { meetingType } from "@/domain/catalog";
import { shortName } from "@/domain/text";
import { addDaysKey, formatDayLong, formatRange, minutesOfDay, minutesToLabel, atLocal, todayKey } from "@/domain/time";
import type { BookingDto } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useOffice } from "@/features/shell/office-context";
import { useBookingUi } from "./booking-provider";
import { EquipmentIcons } from "./meeting-type";
import { DAY_END, DAY_START } from "./time-options";

const SPAN = DAY_END - DAY_START;
const HOURS = Array.from({ length: SPAN / 60 + 1 }, (_, i) => DAY_START / 60 + i);
const pct = (minute: number) => `${((minute - DAY_START) / SPAN) * 100}%`;
const CAPACITY_FILTERS = [0, 4, 6, 10];
const EQUIPMENT_FILTERS = [
  { id: "vks", label: "ВКС" },
  { id: "tv", label: "Экран" },
  { id: "whiteboard", label: "Доска" },
];

interface Selection {
  roomId: string;
  from: number;
  to: number;
}

function minuteFromPointer(event: React.PointerEvent<HTMLElement>): number {
  const rect = event.currentTarget.getBoundingClientRect();
  const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
  return Math.floor((DAY_START + ratio * SPAN) / 15) * 15;
}

export function RoomTimeline({ dateKey, bookings, now }: { dateKey: string; bookings: BookingDto[]; now: number }) {
  const router = useRouter();
  const { officeRooms: rooms, officeFloors: floors, me, peopleById } = useOffice();
  const { openBooking, openDetails } = useBookingUi();
  const [floorId, setFloorId] = useState<string>("all");
  const [minCapacity, setMinCapacity] = useState(0);
  const [equipment, setEquipment] = useState<string[]>([]);
  const [selection, setSelection] = useState<Selection | null>(null);
  const dragging = useRef(false);
  const isToday = dateKey === todayKey(now);
  const nowMinute = minutesOfDay(now);

  const visibleRooms = rooms.filter(
    (r) =>
      r.isActive &&
      (floorId === "all" || r.floorId === floorId) &&
      r.capacity >= minCapacity &&
      equipment.every((eq) => r.equipment.includes(eq)),
  );
  const byRoom = useMemo(() => {
    const map = new Map<string, BookingDto[]>();
    for (const b of bookings) if (b.roomId) map.set(b.roomId, [...(map.get(b.roomId) ?? []), b]);
    return map;
  }, [bookings]);

  const goToDate = (key: string) => router.push(`/rooms?date=${key}`);

  const finishSelection = (sel: Selection) => {
    const from = Math.min(sel.from, sel.to);
    const to = Math.max(sel.from, sel.to) + 15;
    const startMin = from;
    const endMin = to - from < 30 ? Math.min(from + 60, DAY_END) : to;
    if (isToday && startMin + 15 <= nowMinute) {
      toast.error("Это время уже прошло — выберите слот позже");
      return;
    }
    openBooking({ roomId: sel.roomId, dateKey, startMin, endMin });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-full border bg-card p-1">
          <Button variant="ghost" size="icon-sm" onClick={() => goToDate(addDaysKey(dateKey, -1))} aria-label="Предыдущий день">
            <ChevronLeft />
          </Button>
          <span className="min-w-44 text-center text-sm font-semibold first-letter:uppercase">
            {formatDayLong(atLocal(dateKey, 12 * 60))}
          </span>
          <Button variant="ghost" size="icon-sm" onClick={() => goToDate(addDaysKey(dateKey, 1))} aria-label="Следующий день">
            <ChevronRight />
          </Button>
        </div>
        {!isToday && (
          <Button variant="outline" size="sm" onClick={() => goToDate(todayKey(now))}>
            Сегодня
          </Button>
        )}
        <input
          type="date"
          value={dateKey}
          onChange={(e) => e.target.value && goToDate(e.target.value)}
          className="h-8 rounded-full border bg-card px-3 text-sm"
          aria-label="Выбрать дату"
        />
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <FilterChip active={floorId === "all"} onClick={() => setFloorId("all")}>Все этажи</FilterChip>
          {floors.map((f) => (
            <FilterChip key={f.id} active={floorId === f.id} onClick={() => setFloorId(f.id)}>
              {f.level} эт.
            </FilterChip>
          ))}
          <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
          {CAPACITY_FILTERS.map((c) => (
            <FilterChip key={c} active={minCapacity === c} onClick={() => setMinCapacity(c)}>
              {c === 0 ? "Любая" : `${c}+ мест`}
            </FilterChip>
          ))}
          <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
          {EQUIPMENT_FILTERS.map((eq) => (
            <FilterChip
              key={eq.id}
              active={equipment.includes(eq.id)}
              onClick={() =>
                setEquipment((list) => (list.includes(eq.id) ? list.filter((x) => x !== eq.id) : [...list, eq.id]))
              }
            >
              {eq.label}
            </FilterChip>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-[1.75rem] border bg-card">
        <div className="min-w-[1080px]">
          <div className="sticky top-0 z-20 grid grid-cols-[220px_minmax(0,1fr)] border-b bg-card/95 backdrop-blur">
            <div className="sticky left-0 z-10 bg-card px-4 py-3 text-xs font-semibold text-muted-foreground">
              {visibleRooms.length} переговорок
            </div>
            <div className="relative h-10">
              {HOURS.map((h) => (
                <span
                  key={h}
                  className="absolute top-3 -translate-x-1/2 text-xs font-semibold text-muted-foreground tabular"
                  style={{ left: pct(h * 60) }}
                >
                  {h}:00
                </span>
              ))}
            </div>
          </div>

          {visibleRooms.length === 0 && (
            <p className="p-10 text-center text-sm text-muted-foreground">Под фильтры не подходит ни одна переговорка</p>
          )}

          {visibleRooms.map((room) => {
            const list = byRoom.get(room.id) ?? [];
            const sel = selection?.roomId === room.id ? selection : null;
            return (
              <div key={room.id} className="grid grid-cols-[220px_minmax(0,1fr)] border-b last:border-b-0">
                <div className="sticky left-0 z-10 flex items-center gap-2 border-r bg-card px-4 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">«{room.name}»</p>
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      {room.floorLevel} эт. · {room.capacity} мест <EquipmentIcons equipment={room.equipment} />
                    </p>
                  </div>
                  <Link href={`/map?focus=room:${room.id}`} className="rounded-full p-1.5 text-muted-foreground hover:bg-surface hover:text-foreground" aria-label={`«${room.name}» на карте`}>
                    <MapPin className="size-4" />
                  </Link>
                </div>
                <div
                  className="relative h-16 cursor-crosshair touch-none select-none"
                  style={{
                    backgroundImage:
                      "repeating-linear-gradient(to right, var(--border) 0 1px, transparent 1px calc(100% / 13))",
                  }}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    dragging.current = true;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    const m = minuteFromPointer(e);
                    setSelection({ roomId: room.id, from: m, to: m });
                  }}
                  onPointerMove={(e) => {
                    if (!dragging.current) return;
                    const m = minuteFromPointer(e);
                    setSelection((s) => (s && s.roomId === room.id ? { ...s, to: m } : s));
                  }}
                  onPointerUp={() => {
                    if (!dragging.current || !selection) return;
                    dragging.current = false;
                    finishSelection(selection);
                    setSelection(null);
                  }}
                >
                  {isToday && nowMinute > DAY_START && (
                    <div
                      className="pointer-events-none absolute inset-y-0 left-0 bg-[repeating-linear-gradient(135deg,transparent_0_6px,rgb(0_0_0/0.035)_6px_8px)]"
                      style={{ width: pct(Math.min(nowMinute, DAY_END)) }}
                      aria-hidden="true"
                    />
                  )}
                  {sel && (
                    <div
                      className="pointer-events-none absolute inset-y-1.5 rounded-xl border-2 border-dashed border-brand bg-brand-soft"
                      style={{ left: pct(Math.min(sel.from, sel.to)), width: `${((Math.abs(sel.to - sel.from) + 15) / SPAN) * 100}%` }}
                    >
                      <span className="px-2 text-xs font-bold text-brand-text">
                        {minutesToLabel(Math.min(sel.from, sel.to))}–{minutesToLabel(Math.max(sel.from, sel.to) + 15)}
                      </span>
                    </div>
                  )}
                  {list.map((b) => {
                    const type = meetingType(b.typeId);
                    const start = Math.max(minutesOfDay(b.start), DAY_START);
                    const end = Math.min(minutesOfDay(b.end) || 24 * 60, DAY_END);
                    const mine = b.organizerId === me.id || b.participantIds.includes(me.id);
                    const organizer = peopleById.get(b.organizerId);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => openDetails(b)}
                        title={`${b.title} · ${formatRange(b.start, b.end)}`}
                        className={cn(
                          "absolute inset-y-1.5 overflow-hidden rounded-xl border-l-[3px] px-2 py-1 text-left text-xs transition-[filter,transform] hover:z-10 hover:brightness-95",
                          mine && "ring-2 ring-mine ring-offset-1",
                        )}
                        style={{
                          left: pct(start),
                          width: `calc(${((end - start) / SPAN) * 100}% - 2px)`,
                          backgroundColor: `${type.color}1c`,
                          borderLeftColor: type.color,
                        }}
                      >
                        <span className="block truncate font-semibold">{b.title}</span>
                        {end-start>30 && <span className="block truncate text-muted-foreground tabular">
                          {formatRange(b.start, b.end)}
                          {organizer ? ` · ${shortName(organizer.fullName)}` : ""}
                        </span>}
                      </button>
                    );
                  })}
                  {isToday && nowMinute >= DAY_START && nowMinute <= DAY_END && (
                    <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-busy" style={{ left: pct(nowMinute) }} aria-hidden="true" />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>Протяните мышью по свободной дорожке, чтобы выбрать время</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded ring-2 ring-mine" /> ваши встречи</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-0.5 bg-busy" /> сейчас</span>
      </p>
    </div>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-full px-3 py-1 text-xs font-semibold transition-colors",
        active ? "bg-foreground text-background" : "bg-surface text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}
