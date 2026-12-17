"use client";

import { Check, Loader2, ThumbsDown, ThumbsUp } from "lucide-react";
import { useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { meetingType } from "@/domain/catalog";
import { DURATION_VERDICT_LABEL, DURATION_VERDICTS, type DurationVerdict } from "@/domain/feedback";
import { formatDayShort, formatRange } from "@/domain/time";
import { readableShade } from "@/lib/color";
import type { BookingDto } from "@/lib/types";
import { cn } from "@/lib/utils";
import { submitFeedbackAction } from "@/server/actions/feedback-actions";

type Meeting = Pick<BookingDto, "id" | "title" | "typeId" | "start" | "end">;

/** Опрос после встречи: два клика — «полезна ли» и «хватило ли времени». */
export function MeetingFeedback({ meetings }: { meetings: Meeting[] }) {
  const [answered, setAnswered] = useState<string[]>([]);
  const left = meetings.filter((m) => !answered.includes(m.id));

  return (
    <section aria-labelledby="meeting-feedback-title" className="rounded-[1.75rem] border bg-card p-5 sm:p-6">
      <h2 id="meeting-feedback-title" className="text-lg font-bold">Как прошла встреча?</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Два клика. Ответы видны только в общей статистике — по ним хаб подсказывает, сколько времени закладывать на такие встречи.
      </p>
      {left.map((m) => (
        <FeedbackRow key={m.id} meeting={m} onAnswered={() => setAnswered((ids) => [...ids, m.id])} />
      ))}
      {left.length === 0 && (
        <p className="mt-4 flex items-center gap-2 text-sm font-semibold text-brand-text" role="status">
          <Check className="size-4" /> Спасибо! Ответ учтён.
        </p>
      )}
    </section>
  );
}

function FeedbackRow({ meeting, onAnswered }: { meeting: Meeting; onAnswered: () => void }) {
  const [useful, setUseful] = useState<boolean | null>(null);
  const [pending, startTransition] = useTransition();
  const type = meetingType(meeting.typeId);

  const send = (duration: DurationVerdict) => {
    if (useful === null) return;
    startTransition(async () => {
      const result = await submitFeedbackAction({ bookingId: meeting.id, useful, duration });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      onAnswered();
    });
  };

  return (
    <div className="mt-4 rounded-2xl bg-surface p-4">
      <p className="text-xs font-semibold" style={{ color: readableShade(type.color) }}>
        {type.label} · {formatDayShort(meeting.start)}, {formatRange(meeting.start, meeting.end)}
      </p>
      <p className="mt-0.5 font-semibold">{meeting.title}</p>
      <div role="group" aria-label={`Встреча «${meeting.title}» была полезной?`} className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Полезной?</span>
        <Chip pressed={useful === true} onClick={() => setUseful(true)}>
          <ThumbsUp className="size-4" /> Да
        </Chip>
        <Chip pressed={useful === false} onClick={() => setUseful(false)}>
          <ThumbsDown className="size-4" /> Не очень
        </Chip>
      </div>
      {useful !== null && (
        <div role="group" aria-label="Хватило ли времени?" className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">По времени?</span>
          {DURATION_VERDICTS.map((verdict) => (
            <Chip key={verdict} disabled={pending} onClick={() => send(verdict)}>
              {DURATION_VERDICT_LABEL[verdict]}
            </Chip>
          ))}
          {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Отправляем" />}
        </div>
      )}
    </div>
  );
}

function Chip({ pressed, disabled, onClick, children }: { pressed?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors disabled:opacity-60",
        pressed ? "border-foreground bg-foreground text-background" : "bg-card hover:border-foreground/30",
      )}
    >
      {children}
    </button>
  );
}
