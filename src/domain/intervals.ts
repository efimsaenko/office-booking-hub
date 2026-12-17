/** Полуоткрытый интервал [start, end) в миллисекундах. */
export interface Interval {
  start: number;
  end: number;
}

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

export function durationMin(interval: Interval): number {
  return Math.round((interval.end - interval.start) / 60_000);
}

/** Сливает пересекающиеся и смежные интервалы; вход не мутирует. */
export function mergeIntervals(list: readonly Interval[]): Interval[] {
  const sorted = [...list].sort((a, b) => a.start - b.start);
  return sorted.reduce<Interval[]>((acc, current) => {
    const last = acc.at(-1);
    if (last && current.start <= last.end) {
      return [...acc.slice(0, -1), { start: last.start, end: Math.max(last.end, current.end) }];
    }
    return [...acc, { start: current.start, end: current.end }];
  }, []);
}

/** Свободные промежутки внутри окна с учётом занятости. */
export function freeWindows(busy: readonly Interval[], window: Interval): Interval[] {
  const clipped = busy
    .filter((b) => overlaps(b, window))
    .map((b) => ({ start: Math.max(b.start, window.start), end: Math.min(b.end, window.end) }));

  const free: Interval[] = [];
  let cursor = window.start;
  for (const block of mergeIntervals(clipped)) {
    if (block.start > cursor) free.push({ start: cursor, end: block.start });
    cursor = Math.max(cursor, block.end);
  }
  if (cursor < window.end) free.push({ start: cursor, end: window.end });
  return free;
}

/** Брони, пересекающиеся с кандидатом. `excludeId` — бронь, которую редактируем. */
export function findConflicts<T extends Interval & { id?: string }>(
  candidate: Interval,
  existing: readonly T[],
  excludeId?: string,
): T[] {
  return existing.filter((item) => item.id !== excludeId && overlaps(candidate, item));
}
