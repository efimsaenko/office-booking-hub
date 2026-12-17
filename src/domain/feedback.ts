import type { BookingStatus } from "./booking-rules";
import type { MeetingTypeId } from "./catalog";
import { DAY } from "./time";

/* Опрос после встречи: «была ли полезна» и «хватило ли времени». Из ответов — подсказка,
   какую длительность ставить таким встречам: культура коротких встреч без приказов. */

export const DURATION_VERDICTS = ["shorter", "ok", "longer"] as const;
export type DurationVerdict = (typeof DURATION_VERDICTS)[number];

export const DURATION_VERDICT_LABEL: Record<DurationVerdict, string> = {
  shorter: "Можно короче",
  ok: "В самый раз",
  longer: "Не хватило времени",
};

export const FEEDBACK = {
  /** Сколько суток после встречи её предлагают оценить (3 — чтобы в понедельник оценить пятничную). */
  askWithinDays: 3,
  /** С какого числа ответов показываем совет по длительности. */
  minAnswers: 5,
  /** Доля ответов «короче» / «не хватило», после которой советуем изменить длительность. */
  shiftRate: 0.4,
  stepMin: 15,
  shortestMin: 15,
} as const;

export interface FeedbackAnswer {
  typeId: MeetingTypeId;
  /** Длительность оценённой встречи, мин. */
  minutes: number;
  useful: boolean;
  duration: DurationVerdict;
}

export interface TypeFeedback {
  typeId: MeetingTypeId;
  answers: number;
  usefulRate: number;
  shorterRate: number;
  longerRate: number;
  /** Обычная длительность таких встреч (медиана), мин. */
  typicalMin: number;
  suggestedMin: number | null;
  tip: string | null;
}

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)] ?? 0;
};

const pct = (ratio: number) => `${Math.round(ratio * 100)}%`;

function suggestion(typicalMin: number, shorterRate: number, longerRate: number): Pick<TypeFeedback, "suggestedMin" | "tip"> {
  if (shorterRate >= FEEDBACK.shiftRate && shorterRate > longerRate) {
    const shorter = Math.max(FEEDBACK.shortestMin, typicalMin - FEEDBACK.stepMin);
    if (shorter >= typicalMin) return { suggestedMin: null, tip: null };
    return {
      suggestedMin: shorter,
      tip: `${pct(shorterRate)} участников отвечают «можно короче» — попробуйте ${shorter} мин вместо ${typicalMin}`,
    };
  }
  if (longerRate >= FEEDBACK.shiftRate && longerRate > shorterRate) {
    const longer = typicalMin + FEEDBACK.stepMin;
    return {
      suggestedMin: longer,
      tip: `${pct(longerRate)} участников говорят, что времени не хватает — заложите ${longer} мин`,
    };
  }
  return { suggestedMin: null, tip: null };
}

export function summarizeFeedback(answers: readonly FeedbackAnswer[]): TypeFeedback[] {
  const byType = Map.groupBy(answers, (a) => a.typeId);
  return [...byType.entries()]
    .map(([typeId, list]) => {
      const share = (test: (a: FeedbackAnswer) => boolean) => list.filter(test).length / list.length;
      const shorterRate = share((a) => a.duration === "shorter");
      const longerRate = share((a) => a.duration === "longer");
      const typicalMin = median(list.map((a) => a.minutes));
      const enough = list.length >= FEEDBACK.minAnswers;
      return {
        typeId,
        answers: list.length,
        usefulRate: share((a) => a.useful),
        shorterRate,
        longerRate,
        typicalMin,
        ...(enough ? suggestion(typicalMin, shorterRate, longerRate) : { suggestedMin: null, tip: null }),
      };
    })
    .sort((a, b) => b.answers - a.answers);
}

/** Встречу предлагают оценить, когда она прошла, и только первые трое суток. */
export function isFeedbackDue(booking: { end: number; status: BookingStatus }, now: number): boolean {
  return booking.status === "confirmed" && booking.end <= now && now - booking.end <= FEEDBACK.askWithinDays * DAY;
}
