"use client";

import { CheckCircle2, FileUp, Loader2, MinusCircle, RefreshCw, Sparkles, XCircle } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { addDaysKey, todayKey, weekdayOf } from "@/domain/time";
import type { ImportResult } from "@/server/calendar-import";
import { importIcsAction } from "@/server/actions/calendar-actions";
import { useOffice } from "@/features/shell/office-context";

const STATUS_ICON = {
  created: <CheckCircle2 className="size-4 text-brand" />,
  updated: <RefreshCw className="size-4 text-brand" />,
  cancelled: <XCircle className="size-4 text-busy" />,
  skipped: <MinusCircle className="size-4 text-muted-foreground" />,
};

const STATUS_LABEL = { created: "Создана", updated: "Обновлена", cancelled: "Отменена", skipped: "Пропущена" };

/** Пример приглашения в формате Outlook — чтобы показать импорт без настоящего Exchange. */
function sampleInvite(organizerEmail: string, organizerName: string, guest: { email: string; fullName: string } | undefined, roomId: string | undefined): string {
  let day = addDaysKey(todayKey(Date.now()), 1);
  while (weekdayOf(day) > 5) day = addDaysKey(day, 1);
  const compact = day.replace(/-/g, "");
  return [
    "BEGIN:VCALENDAR",
    "METHOD:REQUEST",
    "PRODID:Microsoft Exchange Server 2019",
    "VERSION:2.0",
    "BEGIN:VEVENT",
    `ORGANIZER;CN=${organizerName}:mailto:${organizerEmail}`,
    ...(guest ? [`ATTENDEE;ROLE=REQ-PARTICIPANT;CN=${guest.fullName}:mailto:${guest.email}`] : []),
    ...(roomId ? [`ATTENDEE;CUTYPE=RESOURCE;CN=Переговорка:mailto:${roomId}@rooms.example.invalid`] : []),
    `UID:outlook-demo-${compact}-${Math.random().toString(36).slice(2, 8)}`,
    "SUMMARY:Синк из Outlook: план релиза",
    "DESCRIPTION:Встреча создана в Outlook и импортирована в хаб.\\nПовестка: сроки\\, риски\\, ответственные.",
    `DTSTART;TZID=Russian Standard Time:${compact}T163000`,
    `DTEND;TZID=Russian Standard Time:${compact}T171500`,
    "SEQUENCE:0",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

export function IcsImportDialog() {
  const { me, officePeople, officeRooms } = useOffice();
  const [text, setText] = useState("");
  const [results, setResults] = useState<ImportResult[] | null>(null);
  const [pending, startTransition] = useTransition();
  const guest = officePeople.find((p) => p.departmentId === me.departmentId && p.id !== me.id);
  const room = officeRooms.find((r) => r.capacity >= 4 && r.isActive);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 1_000_000) {
      toast.error("Файл больше 1 МБ");
      return;
    }
    setText(await file.text());
  };

  const submit = () =>
    startTransition(async () => {
      const result = await importIcsAction({ text });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setResults(result.data);
      toast.success(result.message ?? "Готово");
    });

  return (
    <Dialog onOpenChange={(open) => !open && setResults(null)}>
      <DialogTrigger asChild>
        <Button size="lg">
          <FileUp /> Импорт из Outlook
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">Встреча из Outlook → в хаб</DialogTitle>
          <DialogDescription>
            Загрузите приглашение (.ics) из Outlook, Яндекс или Google. Встреча сохранится в базе, переговорка забронируется,
            участникам придёт письмо. Повторная загрузка обновит встречу, отмена — отменит.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-5 text-sm font-semibold hover:border-brand">
            <FileUp className="size-5" /> Выбрать файл .ics
            <input type="file" accept=".ics,text/calendar" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={6}
            placeholder="…или вставьте текст приглашения (BEGIN:VCALENDAR …)"
            className="font-mono text-xs"
            aria-label="Текст приглашения"
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" size="sm" onClick={() => setText(sampleInvite(me.email, me.fullName, guest, room?.id))}>
              <Sparkles className="text-brand" /> Подставить пример приглашения Outlook
            </Button>
            <Button className="ml-auto" disabled={pending || text.trim().length < 20} onClick={submit}>
              {pending && <Loader2 className="animate-spin" />} Импортировать
            </Button>
          </div>
          {results && (
            <ul className="space-y-1.5 rounded-2xl bg-surface p-3">
              {results.map((r) => (
                <li key={r.uid} className="flex items-start gap-2 text-sm">
                  {STATUS_ICON[r.status]}
                  <span className="min-w-0">
                    <span className="font-semibold">{STATUS_LABEL[r.status]}: {r.title}</span>
                    <span className="block text-muted-foreground">{r.message}</span>
                    {r.bookingId && r.status !== "skipped" && (
                      <Link href={`/my?booking=${r.bookingId}`} className="text-xs font-semibold text-brand-text hover:underline">
                        Открыть встречу →
                      </Link>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
