"use client";

import { Check, Loader2, Sparkles } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { suggestRoomsAction, type RoomOption } from "@/server/actions/planning-actions";
import { useOffice } from "@/features/shell/office-context";
import { EquipmentIcons } from "./meeting-type";

const NO_ROOM = "none";

type Props = {
  roomId: string | null;
  onChange: (roomId: string | null) => void;
  query: { dateKey: string; startMin: number; endMin: number; attendees: number; equipment: string[] };
};

export function RoomField({ roomId, onChange, query }: Props) {
  const { officeRooms: rooms, officeFloors: floors, roomsById, activeOffice } = useOffice();
  const [suggestions, setSuggestions] = useState<RoomOption[] | null>(null);
  const [pending, startTransition] = useTransition();
  const room = roomId ? roomsById.get(roomId) : null;
  const tooSmall = room && query.attendees > room.capacity;

  const suggest = () =>
    startTransition(async () => {
      const result = await suggestRoomsAction(query);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setSuggestions(result.data);
      if (result.data.length === 0) toast.info("На это время свободных переговорок нужного размера нет");
    });

  return (
    <div className="space-y-2">
      <div className="flex items-end justify-between gap-2">
        <Label>Переговорка · {activeOffice.city}</Label>
        <Button type="button" variant="ghost" size="sm" onClick={suggest} disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Sparkles className="text-brand" />} Подобрать
        </Button>
      </div>
      <Select value={roomId ?? NO_ROOM} onValueChange={(v) => onChange(v === NO_ROOM ? null : v)}>
        <SelectTrigger className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="max-h-80">
          <SelectItem value={NO_ROOM}>Без переговорки (онлайн или у рабочего места)</SelectItem>
          {floors.map((floor) => (
            <SelectGroup key={floor.id}>
              <SelectLabel>{floor.name}</SelectLabel>
              {rooms
                .filter((r) => r.floorId === floor.id && r.isActive)
                .map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    <span className="font-medium">{r.name}</span>
                    <span className="text-muted-foreground">· {r.capacity} мест</span>
                  </SelectItem>
                ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
      {tooSmall && (
        <p className="text-xs font-medium text-destructive">
          В «{room.name}» {room.capacity} мест, а участников {query.attendees} — нажмите «Подобрать»
        </p>
      )}
      {room && !tooSmall && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {room.floorLevel} этаж · до {room.capacity} человек <EquipmentIcons equipment={room.equipment} />
        </div>
      )}
      {suggestions && suggestions.length > 0 && (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {suggestions.slice(0, 3).map((s, i) => (
            <li key={s.roomId}>
              <button
                type="button"
                onClick={() => onChange(s.roomId)}
                className={cn(
                  "w-full rounded-2xl border bg-card p-3 text-left transition-colors hover:border-primary",
                  roomId === s.roomId && "border-primary ring-2 ring-primary/20",
                )}
              >
                <span className="flex items-center justify-between text-sm font-semibold">
                  «{s.name}»
                  {roomId === s.roomId ? (
                    <Check className="size-4 text-primary" />
                  ) : (
                    i === 0 && <span className="rounded-full bg-accent px-1.5 text-[10px] font-bold text-accent-foreground">лучшая</span>
                  )}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {s.floorLevel} этаж · {s.reasons.join(" · ")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
