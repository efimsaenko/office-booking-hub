/** Русское склонение по числу: plural(5, ["встреча", "встречи", "встреч"]) → "встреч". */
export function plural(n: number, forms: readonly [string, string, string]): string {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (last > 1 && last < 5) return forms[1];
  if (last === 1) return forms[0];
  return forms[2];
}

export function pluralCount(n: number, forms: readonly [string, string, string]): string {
  return `${n} ${plural(n, forms)}`;
}

/** Инициалы для аватара: «Участник 22» → «АС». */
export function initials(fullName: string): string {
  return fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/** Короткое имя: «Участник 22» → «Анна С.» */
export function shortName(fullName: string): string {
  const [first, last] = fullName.split(/\s+/);
  return last ? `${first} ${last[0]}.` : first;
}

/** Нормализация для поиска: регистр, «ё» → «е», лишние пробелы. */
export function normalizeSearch(value: string): string {
  return value.toLowerCase().replaceAll("ё", "е").replace(/\s+/g, " ").trim();
}

/** Куда вернуть после входа: только свой путь. «//host», «/\host» и управляющие символы
    браузер превращает во внешний адрес, поэтому такие значения отбрасываем. */
export function safeNextPath(next: unknown): string {
  if (typeof next !== "string" || !next.startsWith("/")) return "/";
  if (next[1] === "/" || /[\\\u0000-\u001f\u007f]/.test(next)) return "/";
  return next;
}
