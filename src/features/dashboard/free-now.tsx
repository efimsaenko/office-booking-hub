"use client";

import { Loader2, MapPin, Zap } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatTime } from "@/domain/time";
import type { RoomStatusDto } from "@/lib/types";
import { quickBookAction } from "@/server/actions/booking-actions";
import { EquipmentIcons } from "@/features/booking/meeting-type";
import { useOffice } from "@/features/shell/office-context";

/** «Свободно сейчас»: сначала мой этаж, по одному клику — комната ваша на 30 минут. */
export function FreeNow({ statuses, limit = 6 }: { statuses: RoomStatusDto[]; limit?: number }) {
  const { roomsById, me, floorsById } = useOffice();
  const [pendingRoom, setPendingRoom] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const myLevel = floorsById.get(me.floorId)?.level ?? 0;

  const free = statuses
    .filter((s) => s.state === "free")
    .map((s) => ({ status: s, room: roomsById.get(s.roomId) }))
    .filter((x): x is { status: RoomStatusDto; room: NonNullable<typeof x.room> } => Boolean(x.room?.isActive))
    .sort(
      (a, b) =>
        Math.abs(a.room.floorLevel - myLevel) - Math.abs(b.room.floorLevel - myLevel) ||
        (b.status.freeUntil ?? Infinity) - (a.status.freeUntil ?? Infinity),
    )
    .slice(0, limit);

  const book = (roomId: string) => {
    setPendingRoom(roomId);
    startTransition(async () => {
      const result = await quickBookAction({ roomId, minutes: 30, source: "web" });
      setPendingRoom(null);
      if (result.ok) toast.success(result.message);
      else toast.error(result.error);
    });
  };

  if (free.length === 0) {
    return <p className="text-sm text-muted-foreground">Прямо сейчас всё занято. Загляните на карту — что-то освободится скоро.</p>;
  }

  return (
    <ul className="divide-y">
      {free.map(({ status, room }) => (
        <li key={room.id} className="flex items-center gap-3 py-2.5">
          <span className="relative flex size-2.5 shrink-0" aria-hidden="true">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-free opacity-40" />
            <span className="relative inline-flex size-2.5 rounded-full bg-free" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="font-semibold">«{room.name}»</span>
              <EquipmentIcons equipment={room.equipment} />
            </span>
            <span className="block text-xs text-muted-foreground">
              {room.floorLevel} этаж · {room.capacity} мест ·{" "}
              {status.freeUntil ? `свободна до ${formatTime(status.freeUntil)}` : "свободна до конца дня"}
            </span>
          </span>
          <Button variant="ghost" size="icon" asChild aria-label={`«${room.name}» на карте`}>
            <Link href={`/map?focus=room:${room.id}`}>
              <MapPin />
            </Link>
          </Button>
          <Button size="sm" variant="outline" disabled={pendingRoom !== null} onClick={() => book(room.id)}>
            {pendingRoom === room.id ? <Loader2 className="animate-spin" /> : <Zap className="text-brand" />}
            30 мин
          </Button>
        </li>
      ))}
    </ul>
  );
}
