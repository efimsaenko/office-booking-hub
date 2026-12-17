"use client";

import { UserPlus, UsersRound, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PersonAvatar } from "@/features/directory/person-avatar";
import { useOffice } from "@/features/shell/office-context";

type Props = {
  value: string[];
  onChange: (ids: string[]) => void;
};

export function ParticipantsPicker({ value, onChange }: Props) {
  const { people, me, peopleById, departmentsById } = useOffice();
  const [open, setOpen] = useState(false);
  const selected = new Set(value);
  const teammates = people.filter((p) => p.departmentId === me.departmentId && p.id !== me.id);
  const missingTeammates = teammates.filter((p) => !selected.has(p.id));
  const candidates = people.filter((p) => p.id !== me.id && !selected.has(p.id));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" size="sm">
              <UserPlus /> Добавить участников
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80 p-0" align="start">
            <Command>
              <CommandInput placeholder="Имя, должность или отдел…" />
              <CommandList>
                <CommandEmpty>Никого не нашли</CommandEmpty>
                <CommandGroup>
                  {candidates.map((p) => (
                    <CommandItem
                      key={p.id}
                      value={`${p.fullName} ${p.position} ${departmentsById.get(p.departmentId)?.shortName ?? ""}`}
                      onSelect={() => onChange([...value, p.id])}
                    >
                      <PersonAvatar person={p} size="xs" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{p.fullName}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {p.position} · {departmentsById.get(p.departmentId)?.shortName}
                        </span>
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
        {missingTeammates.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange([...value, ...missingTeammates.map((p) => p.id)])}
          >
            <UsersRound /> Весь мой отдел ({teammates.length})
          </Button>
        )}
      </div>
      <ul className="flex flex-wrap gap-1.5" aria-label="Участники">
        <li className="inline-flex items-center gap-1.5 rounded-full bg-accent py-0.5 pr-3 pl-0.5 text-xs font-semibold text-accent-foreground">
          <PersonAvatar person={me} size="xs" /> Вы, организатор
        </li>
        {value.map((id) => {
          const person = peopleById.get(id);
          if (!person) return null;
          return (
            <li
              key={id}
              className="inline-flex items-center gap-1.5 rounded-full bg-surface py-0.5 pr-1 pl-0.5 text-xs font-medium"
            >
              <PersonAvatar person={person} size="xs" />
              {person.fullName}
              <button
                type="button"
                onClick={() => onChange(value.filter((v) => v !== id))}
                className="rounded-full p-0.5 text-muted-foreground hover:bg-black/5 hover:text-foreground"
                aria-label={`Убрать ${person.fullName}`}
              >
                <X className="size-3.5" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
