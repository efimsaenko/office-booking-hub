"use client";

import { Plane } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { setActiveOfficeAction } from "@/server/actions/session-actions";
import { useOffice } from "./office-context";

/** Плашка в сайдбаре: какой офис сейчас на экране. */
export function OfficeInfo() {
  const { activeOffice, officeFloors, officeRooms } = useOffice();
  const levels = officeFloors.map((f) => f.level);
  const floorsLabel = levels.length > 1 ? `${levels.join(", ")} этажи` : `${levels[0] ?? ""} этаж`;
  return (
    <div className="rounded-2xl bg-surface p-3 text-xs text-muted-foreground">
      <p className="font-semibold text-foreground">Офис: {activeOffice.city}</p>
      <p>{floorsLabel} · {officeRooms.length} переговорок</p>
      <p>Переговорки работают 08:00–21:00</p>
    </div>
  );
}

/** Баннер режима командировки: данные чужого города и быстрый возврат домой. */
export function TripBanner() {
  const { isTrip, activeOffice, homeOffice, officePeople } = useOffice();
  const [pending, startTransition] = useTransition();
  if (!isTrip) return null;
  const officeManager = officePeople.find((p) => p.roles.includes("office"));
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b bg-soon/10 px-4 py-2 text-sm lg:px-8" role="status">
      <Plane className="size-4 text-soon" />
      <span className="font-semibold">Командировка: {activeOffice.city}.</span>
      <span className="text-muted-foreground">Переговорки, карта и аналитика — по этому офису.</span>
      {officeManager && (
        <Link href={`/people/${officeManager.id}`} className="font-semibold text-brand-text hover:underline">
          Местный офис-менеджер: {officeManager.fullName}
        </Link>
      )}
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(async () => void (await setActiveOfficeAction({ officeId: homeOffice.id })))}
        className="ml-auto font-semibold underline-offset-2 hover:underline"
      >
        Вернуться в {homeOffice.city}
      </button>
    </div>
  );
}
