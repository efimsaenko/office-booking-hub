import type { CSSProperties } from "react";
import { WEEKDAY_SHORT } from "@/domain/recurrence";
import type { RoomUsage } from "@/domain/analytics";
import { cn } from "@/lib/utils";

const pct = (ratio: number) => `${Math.round(ratio * 100)}%`;

/** Тепловая карта загрузки: дни недели × часы. Цвет — фирменная зелёная шкала. */
export function Heatmap({ heatmap, hours }: { heatmap: number[][]; hours: number[] }) {
  const max = Math.max(0.01, ...heatmap.flat());
  return (
    // tabIndex: прокручиваемую область можно листать с клавиатуры (WCAG, axe scrollable-region-focusable)
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Тепловая карта загрузки">
      <table className="w-full min-w-[560px] border-separate border-spacing-1 text-xs">
        <caption className="sr-only">Доля занятых переговорок по дням недели и часам</caption>
        <thead>
          <tr>
            <th scope="col" className="w-8" />
            {hours.map((h) => (
              <th key={h} scope="col" className="font-semibold text-muted-foreground tabular">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {heatmap.map((row, w) => (
            <tr key={w}>
              <th scope="row" className="pr-1 text-left font-semibold text-muted-foreground uppercase">{WEEKDAY_SHORT[w]}</th>
              {row.map((ratio, h) => {
                const intensity = ratio / max;
                return (
                  <td
                    key={h}
                    title={`${WEEKDAY_SHORT[w]} ${hours[h]}:00 — занято ${pct(ratio)} переговорок`}
                    className={cn("h-9 rounded-md text-center font-semibold tabular", ratio > 0 ? "heat-cell" : "bg-surface")}
                    // шкала зелёного своя для каждой темы — см. .heat-cell в globals.css
                    style={{ "--heat-light": `${Math.round(12 + intensity * 78)}%`, "--heat-dark": `${Math.round(8 + intensity * 37)}%` } as CSSProperties}
                  >
                    {ratio >= 0.05 ? Math.round(ratio * 100) : ""}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RoomUsageList({ rooms }: { rooms: RoomUsage[] }) {
  return (
    <ul className="space-y-2.5">
      {rooms.map((r) => {
        const oversized = r.capacity >= 8 && r.meetings > 0 && r.seatRatio < 0.4;
        return (
          <li key={r.roomId} className="grid grid-cols-[8.5rem_minmax(0,1fr)_3rem] items-center gap-3 text-sm">
            <span className="truncate font-semibold">
              «{r.name}» <span className="font-normal text-muted-foreground">{r.capacity}</span>
            </span>
            <span className="relative h-7 overflow-hidden rounded-lg bg-surface">
              <span className="absolute inset-y-0 left-0 rounded-lg bg-brand/80 dark:bg-brand/35" style={{ width: pct(Math.min(1, r.utilization)) }} />
              <span
                className="absolute inset-y-0 left-2 flex items-center text-xs font-medium text-foreground"
              >
                в среднем {r.avgAttendees.toFixed(1).replace(".", ",")} чел. из {r.capacity}
                {oversized && " · велика для своих встреч"}
              </span>
            </span>
            <span className="text-right font-bold tabular">{pct(r.utilization)}</span>
          </li>
        );
      })}
    </ul>
  );
}
