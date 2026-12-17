"use client";

import { Save } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { RoomDto } from "@/lib/types";
import { updateRoomAction } from "@/server/actions/admin-actions";
import { EquipmentIcons } from "@/features/booking/meeting-type";

/** Управление комнатами: закрыть на ремонт, поправить вместимость. */
export function RoomsManager({ rooms }: { rooms: RoomDto[] }) {
  const [capacity, setCapacity] = useState<Record<string, number>>(() => Object.fromEntries(rooms.map((r) => [r.id, r.capacity])));
  const [pending, startTransition] = useTransition();

  const save = (payload: { roomId: string; isActive?: boolean; capacity?: number }) =>
    startTransition(async () => {
      const result = await updateRoomAction(payload);
      if (result.ok) toast.success(result.message);
      else toast.error(result.error);
    });

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th scope="col" className="py-2 font-semibold">Переговорка</th>
            <th scope="col" className="py-2 font-semibold">Этаж</th>
            <th scope="col" className="py-2 font-semibold">Оборудование</th>
            <th scope="col" className="py-2 font-semibold">Мест</th>
            <th scope="col" className="py-2 font-semibold">Доступна</th>
          </tr>
        </thead>
        <tbody>
          {rooms.map((r) => {
            const changed = capacity[r.id] !== r.capacity;
            return (
              <tr key={r.id} className="border-b last:border-b-0">
                <td className="py-2.5 font-semibold">«{r.name}»</td>
                <td className="py-2.5">{r.floorLevel}</td>
                <td className="py-2.5"><EquipmentIcons equipment={r.equipment} /></td>
                <td className="py-2.5">
                  <span className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={capacity[r.id]}
                      onChange={(e) => setCapacity((c) => ({ ...c, [r.id]: Number(e.target.value) }))}
                      className="h-8 w-16 rounded-lg border bg-card px-2 tabular"
                      aria-label={`Вместимость «${r.name}»`}
                    />
                    {changed && (
                      <Button size="icon-sm" variant="outline" disabled={pending} onClick={() => save({ roomId: r.id, capacity: capacity[r.id] })} aria-label="Сохранить">
                        <Save />
                      </Button>
                    )}
                  </span>
                </td>
                <td className="py-2.5">
                  <Switch
                    checked={r.isActive}
                    disabled={pending}
                    onCheckedChange={(isActive) => save({ roomId: r.id, isActive })}
                    aria-label={`«${r.name}» доступна для бронирования`}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
