"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { meetingType } from "@/domain/catalog";
import { WEEKDAY_SHORT } from "@/domain/recurrence";
import { addDaysKey, atLocal, formatDayShort, formatRange, formatTime, localDateKey, minutesOfDay, todayKey, weekdayOf } from "@/domain/time";
import type { BookingDto } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useBookingUi } from "@/features/booking/booking-provider";
import { useOffice } from "@/features/shell/office-context";

const START_HOUR = 8;
const END_HOUR = 21;
const HOUR_PX = 92;

// Пересекающиеся встречи делят ширину своей группы, соседние интервалы остаются независимыми.
function calendarLanes(items: BookingDto[]) {
  const events = [...items].sort((a,b) => a.start-b.start || b.end-a.end);
  const result: {booking:BookingDto; lane:number; columns:number}[] = [];
  let groupStart=0;
  let ends:number[]=[];
  for(const booking of events){
    if(ends.every(end=>end<=booking.start)){
      groupStart=result.length;
      ends=[];
    }
    const free=ends.findIndex(end=>end<=booking.start);
    const lane=free<0 ? ends.length : free;
    ends[lane]=booking.end;
    result.push({booking,lane,columns:ends.length});
    if(free<0)for(let i=groupStart;i<result.length;i++)result[i].columns=ends.length;
  }
  return result;
}
const HOURS = Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i);

type Props = {
  weekStart: string;
  bookings: BookingDto[];
  now: number;
  scope: "me" | "team";
};

/** Неделя встреч: клик по пустому месту — новая бронь на это время, по встрече — карточка. */
export function WeekCalendar({ weekStart, bookings, now, scope }: Props) {
  const router = useRouter();
  const { openBooking, openDetails } = useBookingUi();
  const { me, roomsById } = useOffice();
  const hasWeekend = bookings.some((b) => weekdayOf(localDateKey(b.start)) > 5);
  const days = Array.from({ length: hasWeekend ? 7 : 5 }, (_, i) => addDaysKey(weekStart, i));
  const today = todayKey(now);
  const nowMin = minutesOfDay(now);
  const go = (week: string, nextScope = scope) => router.push(`/calendar?week=${week}&scope=${nextScope}`);
  const schedule = days.map(day => calendarLanes(bookings.filter(b => localDateKey(b.start) === day)));
  const widths = schedule.map(list => Math.max(1, ...list.map(event => event.columns)) * 158);
  const columns = { gridTemplateColumns: "3.5rem " + widths.map(width => "minmax(" + width + "px, 1fr)").join(" ") };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-full border bg-card p-1">
          <Button variant="ghost" size="icon-sm" onClick={() => go(addDaysKey(weekStart, -7))} aria-label="Предыдущая неделя">
            <ChevronLeft />
          </Button>
          <span className="min-w-48 text-center text-sm font-semibold">
            {formatDayShort(atLocal(days[0], 720))} — {formatDayShort(atLocal(days[days.length - 1], 720))}
          </span>
          <Button variant="ghost" size="icon-sm" onClick={() => go(addDaysKey(weekStart, 7))} aria-label="Следующая неделя">
            <ChevronRight />
          </Button>
        </div>
        <Button variant="outline" size="sm" onClick={() => go(today)}>
          Эта неделя
        </Button>
        <div className="ml-auto flex gap-1 rounded-full bg-surface p-1" role="group" aria-label="Чьи встречи">
          {(
            [
              ["me", "Мои встречи"],
              ["team", "Мой отдел"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={scope === value}
              onClick={() => go(weekStart, value)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors",
                scope === value ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3 md:hidden" aria-label="Повестка недели">
        {days.map((day,i)=>{
          const list=schedule[i].map(event=>event.booking);
          return <section key={day} className="rounded-2xl border bg-card p-3">
            <div className="mb-1 flex items-center justify-between">
              <h2 className={cn("font-semibold",day===today&&"text-brand-text")}>
                {WEEKDAY_SHORT[i]} · {formatDayShort(atLocal(day,720))}{day===today?" · Сегодня":""}
              </h2>
              <Button size="sm" variant="ghost" onClick={()=>openBooking({dateKey:day})}>+ Встреча</Button>
            </div>
            {!list.length&&<p className="text-sm text-muted-foreground">Нет встреч</p>}
            {list.map(b=>{
              const room=b.roomId?roomsById.get(b.roomId):null;
              return <div key={b.id} className="mt-2 grid grid-cols-[3.1rem_minmax(0,1fr)] items-center gap-2">
                <time className="text-sm font-medium tabular">{formatTime(b.start)}</time>
                <button type="button" onClick={()=>openDetails(b)}
                  className="min-h-11 rounded-lg border-l-[3px] bg-surface px-3 py-2 text-left text-sm [overflow-wrap:anywhere]"
                  style={{borderLeftColor:meetingType(b.typeId).color}}>
                  <span className="block font-semibold">{b.title}</span>
                  {b.end-b.start>1800000&&<span className="block text-xs text-muted-foreground">{formatRange(b.start,b.end)}{room?" · "+room.name:""}</span>}
                </button>
              </div>;
            })}
          </section>;
        })}
      </div>
      <div className="hidden overflow-x-auto rounded-[1.75rem] border bg-card md:block">
        <div style={{minWidth:56+widths.reduce((sum,w)=>sum+w,0)}}>
          <div className="grid border-b" style={columns}>
            <span />
            {days.map((d, i) => (
              <div key={d} className={cn("border-l px-3 py-2.5 text-sm", d === today && "bg-brand-soft/60")}>
                <span className="font-semibold text-muted-foreground uppercase">{WEEKDAY_SHORT[i]}</span>{" "}
                <span className={cn("font-bold", d === today && "text-brand-text")}>{formatDayShort(atLocal(d, 720))}</span>
              </div>
            ))}
          </div>
          <div className="grid" style={columns}>
            <div>
              {HOURS.map((h) => (
                <div key={h} className="pr-2 text-right text-xs text-muted-foreground tabular" style={{ height: HOUR_PX }}>
                  {h}:00
                </div>
              ))}
            </div>
            {days.map((d,dayIndex) => {
              return (
                <div
                  key={d}
                  className={cn("relative border-l", d === today && "bg-brand-soft/20")}
                  style={{
                    height: HOURS.length * HOUR_PX,
                    backgroundImage: `repeating-linear-gradient(to bottom, var(--border) 0 1px, transparent 1px ${HOUR_PX}px)`,
                  }}
                >
                  {HOURS.map((h) => (
                    <button
                      key={h}
                      type="button"
                      className="absolute inset-x-0 cursor-cell hover:bg-brand-soft/40"
                      style={{ top: (h - START_HOUR) * HOUR_PX, height: HOUR_PX }}
                      onClick={() => openBooking({ dateKey: d, startMin: h * 60, endMin: h * 60 + 60 })}
                      aria-label={`Новая встреча ${formatDayShort(atLocal(d, 720))} в ${h}:00`}
                    />
                  ))}
                  {schedule[dayIndex].map(({booking:b,lane,columns:lanes}) => {
                    const type = meetingType(b.typeId);
                    const startMin = Math.max(minutesOfDay(b.start), START_HOUR * 60);
                    const endMin = Math.min(minutesOfDay(b.end) || 24 * 60, END_HOUR * 60);
                    const room = b.roomId ? roomsById.get(b.roomId) : null;
                    const mine = b.organizerId === me.id || b.participantIds.includes(me.id);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        title={[b.title, formatRange(b.start,b.end),room?.name].filter(Boolean).join(" · ")}
                        onClick={() => openDetails(b)}
                        className={cn(
                          "absolute z-[1] flex flex-col overflow-hidden rounded-lg border-l-[3px] px-2 text-left text-xs leading-4 hover:z-10 hover:ring-1 hover:ring-brand focus-visible:z-10",
                          endMin-startMin>=60 ? "justify-start pt-2" : "justify-center",
                          !mine && "border-y border-r border-dashed",
                        )}
                        style={{
                          left: `calc(${100*lane/lanes}% + 3px)`,
                          width: `calc(${100/lanes}% - 6px)`,
                          top: ((startMin - START_HOUR * 60) / 60) * HOUR_PX + 1,
                          height: Math.max(20, ((endMin - startMin) / 60) * HOUR_PX - 3),
                          backgroundColor: `color-mix(in oklab, ${type.color} 14%, var(--card))`,
                          borderLeftColor: type.color,
                        }}
                      >
                        <span className={cn("w-full font-semibold [overflow-wrap:anywhere]",endMin-startMin<30?"truncate":"line-clamp-2")}>{b.title}</span>
                        {endMin - startMin > 30 && <span className={cn("block w-full text-foreground/80 tabular [overflow-wrap:anywhere]", endMin-startMin>=60 ? "mt-0.5 line-clamp-3" : "line-clamp-2")}>
                          {formatRange(b.start, b.end)}
                          {room && (endMin-startMin>=60 ? <><br />{room.name}</> : ` · ${room.name}`)}
                        </span>}
                      </button>
                    );
                  })}
                  {d === today && nowMin >= START_HOUR * 60 && nowMin <= END_HOUR * 60 && (
                    <div
                      className="pointer-events-none absolute inset-x-0 h-0.5 bg-busy"
                      style={{ top: ((nowMin - START_HOUR * 60) / 60) * HOUR_PX }}
                      aria-hidden="true"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
