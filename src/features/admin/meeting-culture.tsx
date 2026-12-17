import { Lightbulb } from "lucide-react";
import { meetingType } from "@/domain/catalog";
import type { TypeFeedback } from "@/domain/feedback";
import { readableShade } from "@/lib/color";

const pct = (ratio: number) => `${Math.round(ratio * 100)}%`;
/** Подпись внутри полосы — только если сегмент достаточно широкий, чтобы цифры не налезали. */
const LABEL_MIN_SHARE = 0.12;

const SEGMENTS = [
  { key: "shorter", label: "можно короче", className: "bg-amber-200 text-amber-950 dark:bg-amber-400/30 dark:text-amber-100" },
  { key: "ok", label: "в самый раз", className: "bg-brand-soft text-accent-foreground" },
  { key: "longer", label: "не хватило времени", className: "bg-sky-200 text-sky-950 dark:bg-sky-400/30 dark:text-sky-100" },
] as const;

/** Культура встреч: полезность и «хватило ли времени» по типам — из опроса после встречи. */
export function MeetingCulture({ summary }: { summary: TypeFeedback[] }) {
  if (summary.length === 0) {
    return <p className="text-sm text-muted-foreground">Пока нет ответов — опрос появляется у участников на главной после встречи.</p>;
  }
  return (
    <div className="space-y-4">
      <ul className="space-y-4">
        {summary.map((f) => {
          const type = meetingType(f.typeId);
          const shares = { shorter: f.shorterRate, ok: Math.max(0, 1 - f.shorterRate - f.longerRate), longer: f.longerRate };
          return (
            <li key={f.typeId} className="grid grid-cols-1 gap-2 sm:grid-cols-[11rem_minmax(0,1fr)_7rem] sm:items-center">
              <span className="text-sm font-semibold" style={{ color: readableShade(type.color) }}>
                {type.label} <span className="font-normal text-muted-foreground">· {f.answers} отв.</span>
              </span>
              <span
                className="flex h-7 overflow-hidden rounded-lg bg-surface text-[11px] font-semibold tabular"
                role="img"
                aria-label={SEGMENTS.map((s) => `${s.label} ${pct(shares[s.key])}`).join(", ")}
              >
                {SEGMENTS.map((s) => (
                  <span key={s.key} className={`flex items-center justify-center ${s.className}`} style={{ width: pct(shares[s.key]) }}>
                    {shares[s.key] >= LABEL_MIN_SHARE ? pct(shares[s.key]) : ""}
                  </span>
                ))}
              </span>
              <span className="text-sm sm:text-right">
                <b className="tabular">{pct(f.usefulRate)}</b> <span className="text-muted-foreground">полезны</span>
              </span>
              {f.tip && (
                <p className="flex gap-2 text-sm text-foreground/85 sm:col-span-3">
                  <Lightbulb className="mt-0.5 size-4 shrink-0 text-brand-text" aria-hidden="true" />
                  <span>
                    <b>{type.label}:</b> {f.tip}
                  </span>
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-hidden="true">
        {SEGMENTS.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span className={`size-3 rounded ${s.className}`} /> {s.label}
          </span>
        ))}
      </p>
    </div>
  );
}
