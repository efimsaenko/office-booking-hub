/* Тема оформления: светлая (по умолчанию — светлый стиль), тёмная или как в системе.
   Выбор хранится в cookie, чтобы сервер сразу отдал нужный класс, а для «как в системе»
   маленький скрипт в <head> ставит класс до первой отрисовки — без вспышки светлой темы. */

export type ThemeMode = "light" | "dark" | "system";
export const THEME_COOKIE = "hub_theme";
const YEAR_SECONDS = 60 * 60 * 24 * 365;

export function parseThemeMode(value: string | undefined): ThemeMode {
  return value === "dark" || value === "system" ? value : "light";
}

/** Выполняется в <head> до отрисовки и следит за сменой темы системы. Без внешних данных — только cookie. */
export const THEME_INIT_SCRIPT = `(function(){try{var d=document.documentElement;function mode(){var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(\\w+)/);return m?m[1]:"light";}function apply(){var t=mode();var dark=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);d.classList.toggle("dark",dark);d.style.colorScheme=dark?"dark":"light";}apply();matchMedia("(prefers-color-scheme: dark)").addEventListener("change",function(){if(mode()==="system")apply();});}catch(e){}})();`;

export function readThemeMode(): ThemeMode {
  const match = document.cookie.match(new RegExp(`(?:^|; )${THEME_COOKIE}=(\\w+)`));
  return parseThemeMode(match?.[1]);
}

/** Сохранить выбор и применить сразу; смена цветов — плавная, если пользователь не отключил анимации. */
export function setThemeMode(mode: ThemeMode): void {
  document.cookie = `${THEME_COOKIE}=${mode}; path=/; max-age=${YEAR_SECONDS}; samesite=lax`;
  const root = document.documentElement;
  const dark = mode === "dark" || (mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  root.classList.add("theme-transition");
  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";
  window.setTimeout(() => root.classList.remove("theme-transition"), 300);
}
