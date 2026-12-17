"use client";

import { Building2, CalendarCheck2, CalendarPlus, DoorOpen, HeartHandshake, LifeBuoy, Map, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";
import { equipmentLabel } from "@/domain/catalog";
import { parseQuickBooking, type QuickBooking } from "@/domain/quick-parse";
import { atLocal, formatDayLong, minutesToLabel } from "@/domain/time";
import { useBookingUi } from "@/features/booking/booking-provider";
import { PersonAvatar } from "@/features/directory/person-avatar";
import { useOffice } from "./office-context";

function searchScore(value: string, query: string) {
  const clean = (s: string) => s.toLowerCase().replaceAll("ё", "е").trim();
  const text = clean(value);
  const words = clean(query);
  if (!words || text.includes(words)) return 1;
  return words.split(/\s+/).every(word => text.includes(word)) ? 0.8 : 0;
}

function describeQuick(q: QuickBooking): string {
  const parts = [formatDayLong(atLocal(q.dateKey, 12 * 60))];
  if (q.startMin !== undefined) parts.push(`${minutesToLabel(q.startMin)}–${minutesToLabel(q.endMin ?? q.startMin + 60)}`);
  if (q.attendees) parts.push(`${q.attendees} чел.`);
  if (q.equipment.length) parts.push(q.equipment.map(equipmentLabel).join(", "));
  return parts.join(" · ");
}

/** Ctrl+K: поиск по людям, переговоркам, отделам и вопросам + бронь обычной фразой. */
export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const { openBooking } = useBookingUi();
  const { people, rooms, departments, topics, departmentsById } = useOffice();
  const [query, setQuery] = useState("");
  const [queryTime, setQueryTime] = useState(Date.now);
  const quick = useMemo(() => parseQuickBooking(query, queryTime), [query, queryTime]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.code === "KeyK") {
        event.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  const close = () => {
    onOpenChange(false);
    setQuery("");
  };
  const go = (href: string) => {
    close();
    router.push(href);
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      title="Поиск по хабу"
      description="Люди, переговорки, отделы, вопросы и быстрая бронь"
      className="sm:max-w-2xl"
    >
      <Command filter={searchScore}>
        <CommandInput
          value={query}
          onValueChange={value => { setQueryTime(Date.now()); setQuery(value); }}
          placeholder="Кого или что ищем? Или: «переговорка на 6 завтра в 15 с ВКС»"
        />
        <CommandList className="max-h-[60vh]">
          <CommandEmpty>Ничего не нашли. Попробуйте «отпуск», «ВКС» или фамилию.</CommandEmpty>
          {quick && (
            <CommandGroup heading="Быстрая бронь">
              <CommandItem
                value={`быстрая бронь ${query}`}
                onSelect={() => {
                  close();
                  openBooking({
                    dateKey: quick.dateKey,
                    startMin: quick.startMin,
                    endMin: quick.endMin,
                    title: quick.title,
                    equipment: quick.equipment,
                    attendees: quick.attendees,
                    source: "command",
                  });
                }}
              >
                <Sparkles className="text-brand" />
                <span className="font-semibold">Забронировать:</span>
                <span className="truncate text-muted-foreground first-letter:uppercase">{describeQuick(quick)}</span>
                <CommandShortcut>Enter</CommandShortcut>
              </CommandItem>
            </CommandGroup>
          )}
          <CommandGroup heading="Действия">
            <CommandItem value="забронировать переговорку новая встреча" onSelect={() => { close(); openBooking(); }}>
              <CalendarPlus /> Забронировать переговорку
            </CommandItem>
            <CommandItem value="кто мой hr контакты к кому обратиться" onSelect={() => go("/contacts")}>
              <HeartHandshake /> Кто мой HR и к кому обратиться
            </CommandItem>
            <CommandItem value="свободные переговорки сейчас карта" onSelect={() => go("/map?layer=rooms")}>
              <Map /> Свободные переговорки на карте
            </CommandItem>
            <CommandItem value="все активности занятия клубы спорт" onSelect={() => go("/activities")}>
              <CalendarCheck2 /> Все активности
            </CommandItem>
            <CommandItem value="мои встречи календарь" onSelect={() => go("/my")}>
              <CalendarCheck2 /> Мои встречи
            </CommandItem>
          </CommandGroup>
          <CommandGroup heading="К кому обратиться">
            {topics.map((t) => (
              <CommandItem key={t.id} value={`${t.title} ${t.keywords.join(" ")} ${t.category}`} onSelect={() => go(`/contacts?topic=${t.id}`)}>
                <LifeBuoy />
                <span>{t.title}</span>
                <span className="ml-auto text-xs text-muted-foreground">{t.category}</span>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Люди">
            {people.map((p) => (
              <CommandItem
                key={p.id}
                value={`${p.fullName} ${p.position} ${departmentsById.get(p.departmentId)?.name ?? ""}`}
                onSelect={() => go(`/people/${p.id}`)}
              >
                <PersonAvatar person={p} size="xs" />
                <span>{p.fullName}</span>
                <span className="ml-auto truncate text-xs text-muted-foreground">
                  {p.position} · {departmentsById.get(p.departmentId)?.shortName}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Переговорки">
            {rooms.filter(r=>r.isActive).map((r) => (
              <CommandItem key={r.id} value={`переговорка ${r.name} ${r.capacity} мест этаж ${r.floorLevel}`} onSelect={() => go(`/map?focus=room:${r.id}`)}>
                <DoorOpen />
                <span>«{r.name}»</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {r.floorLevel} этаж · {r.capacity} мест
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Отделы">
            {departments.map((d) => (
              <CommandItem key={d.id} value={`отдел ${d.name} ${d.askAbout.join(" ")}`} onSelect={() => go(`/departments/${d.id}`)}>
                <Building2 />
                <span>{d.name}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
