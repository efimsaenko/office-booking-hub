import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { parseThemeMode, THEME_COOKIE, THEME_INIT_SCRIPT } from "@/lib/theme";

/* Inter (файлы из @fontsource) через next/font: предзагрузка и запасной шрифт с подогнанными метриками,
   поэтому текст не перестраивается, когда шрифт догрузился (CLS). Латиница и кириллица — отдельные
   файлы: браузер берёт символ из того, где он есть, а запасной Arial нужен только кириллице. */
const interLatin = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-inter-latin",
  adjustFontFallback: false,
});
const interCyrillic = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-cyrillic-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-inter-cyrillic",
});

export const metadata: Metadata = {
  title: {
    default: "Office Booking Hub — бронирование и карта офиса",
    template: "%s · Office Booking Hub",
  },
  description:
    "Бронирование переговорок, запись к специалистам и интерактивная карта офиса сервиса",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1011" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const theme = parseThemeMode((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html
      lang="ru"
      className={`${interLatin.variable} ${interCyrillic.variable} h-full antialiased${theme === "dark" ? " dark" : ""}`}
      style={{ colorScheme: theme === "dark" ? "dark" : "light" }}
      // «как в системе» класс ставит скрипт ниже ещё до гидратации — это ожидаемое расхождение
      suppressHydrationWarning
    >
      <head>
        {/* Константа без внешних данных: выбирает тему до первой отрисовки, чтобы не мигала светлая */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full">
        <TooltipProvider delayDuration={250}>{children}</TooltipProvider>
        <Toaster position="bottom-right" richColors closeButton />
      </body>
    </html>
  );
}
