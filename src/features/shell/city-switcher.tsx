"use client";

import { Check, ChevronDown, MapPin, Plane } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { setActiveOfficeAction } from "@/server/actions/session-actions";
import { useOffice } from "./office-context";

/** Город справа сверху: данные хаба — по выбранному офису. Переключение — как в командировке. */
export function CitySwitcher() {
  const { offices, activeOffice, homeOffice, isTrip, floors, rooms } = useOffice();
  const [pending, startTransition] = useTransition();

  const choose = (officeId: string) =>
    startTransition(async () => {
      // Фокус карты из старого города не должен удерживать карту там после смены города
      if (window.location.pathname === "/map" && window.location.search) {
        window.history.replaceState(null, "", "/map");
      }
      const result = await setActiveOfficeAction({ officeId });
      if (!result.ok) {
        toast.error(result.error ?? "Не удалось переключить офис");
        return;
      }
      const city = offices.find((o) => o.id === officeId)?.city;
      toast.success(officeId === homeOffice.id ? `Вы снова в своём офисе: ${city}` : `Командировка: показываем офис «${city}»`);
    });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={pending}
          className={cn(
            "inline-flex h-10 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition-colors",
            isTrip ? "border-soon/60 bg-soon/10 text-foreground" : "bg-card hover:bg-surface",
          )}
        >
          {isTrip ? <Plane className="size-4 text-soon" /> : <MapPin className="size-4 text-brand" />}
          <span className="hidden md:inline">{activeOffice.city}</span>
          <span className="md:hidden">{activeOffice.shortName}</span>
          {/* имя кнопки начинается с видимого текста — так голосовое управление находит её по надписи (WCAG 2.5.3) */}
          <span className="sr-only"> — сменить город</span>
          <ChevronDown className="size-4 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>Офис, который смотрите</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {offices.map((o) => {
          const floorCount = floors.filter((f) => f.officeId === o.id).length;
          const roomCount = rooms.filter((r) => r.officeId === o.id).length;
          return (
            <DropdownMenuItem key={o.id} onSelect={() => choose(o.id)} className="items-start gap-3 py-2">
              {o.id === activeOffice.id ? <Check className="mt-0.5 text-brand" /> : <span className="size-4" />}
              <span className="min-w-0">
                <span className="block font-semibold">
                  {o.city}
                  {o.id === homeOffice.id && <span className="ml-1.5 text-xs font-medium text-brand-text">ваш офис</span>}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {o.address} · {floorCount} {floorCount === 1 ? "этаж" : "этажа"} · {roomCount} переговорок
                </span>
              </span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
