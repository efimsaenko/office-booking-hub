"use client";

import { BellRing, CalendarPlus, CalendarX2, ExternalLink, Inbox, Paperclip } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { EmailMessage } from "@/db/schema";
import { formatDayShort, formatTime } from "@/domain/time";
import { cn } from "@/lib/utils";
import { markMailReadAction } from "@/server/actions/calendar-actions";

const STATUS = {
  stored: { label: "в демо-ящике", tone: "bg-surface text-muted-foreground" },
  sent: { label: "отправлено по SMTP", tone: "bg-accent text-accent-foreground" },
  failed: { label: "ошибка доставки", tone: "bg-destructive/10 text-destructive" },
} as const;

/** Почтовый ящик: письма-приглашения с вложением .ics — как их увидит сотрудник в Outlook. */
export function MailClient({ messages, showRecipient }: { messages: EmailMessage[]; showRecipient: boolean }) {
  const [selectedId, setSelectedId] = useState<string | null>(messages[0]?.id ?? null);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [, startTransition] = useTransition();
  const selected = messages.find((m) => m.id === selectedId) ?? null;

  const open = (message: EmailMessage) => {
    setSelectedId(message.id);
    if (!message.readAt && !readIds.has(message.id)) {
      setReadIds((ids) => new Set(ids).add(message.id));
      startTransition(() => markMailReadAction({ id: message.id }));
    }
  };

  if (messages.length === 0) {
    return (
      <div className="rounded-[1.75rem] border bg-card p-12 text-center">
        <Inbox className="mx-auto size-10 text-muted-foreground" />
        <p className="mt-3 font-semibold">Писем пока нет</p>
        <p className="text-sm text-muted-foreground">Забронируйте встречу с коллегой — приглашение придёт сюда и в календарь.</p>
      </div>
    );
  }

  return (
    <div className="grid overflow-hidden rounded-[1.75rem] border bg-card lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      <ul className="max-h-[70dvh] divide-y overflow-y-auto border-b lg:border-r lg:border-b-0" aria-label="Письма">
        {messages.map((m) => {
          const unread = !m.readAt && !readIds.has(m.id);
          return (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => open(m)}
                aria-current={m.id === selectedId}
                className={cn("w-full px-4 py-3 text-left transition-colors hover:bg-surface", m.id === selectedId && "bg-surface")}
              >
                <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="truncate">{showRecipient ? `→ ${m.toName}` : "Office Booking Hub"}</span>
                  <span className="shrink-0 tabular">{formatDayShort(m.createdAt)}, {formatTime(m.createdAt)}</span>
                </span>
                <span className={cn("mt-0.5 flex items-center gap-1.5 text-sm", unread ? "font-bold" : "font-medium")}>
                  {unread && <span className="size-2 shrink-0 rounded-full bg-brand" aria-label="новое" />}
                  {m.method === "CANCEL" ? (
                    <CalendarX2 className="size-3.5 shrink-0 text-busy" />
                  ) : m.method ? (
                    <CalendarPlus className="size-3.5 shrink-0 text-brand" />
                  ) : (
                    <BellRing className="size-3.5 shrink-0 text-soon" aria-label="напоминание" />
                  )}
                  <span className="truncate">{m.subject}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {selected && (
        <article className="min-w-0 p-5 sm:p-7">
          <h2 className="text-xl font-bold">{selected.subject}</h2>
          <dl className="mt-3 grid grid-cols-[4rem_minmax(0,1fr)] gap-y-1 text-sm">
            <dt className="text-muted-foreground">От</dt>
            <dd>Office Booking Hub &lt;hub@example.invalid&gt;</dd>
            <dt className="text-muted-foreground">Кому</dt>
            <dd className="truncate">{selected.toName} &lt;{selected.toEmail}&gt;</dd>
            <dt className="text-muted-foreground">Статус</dt>
            <dd>
              <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", STATUS[selected.status].tone)}>
                {STATUS[selected.status].label}
              </span>
              {selected.error && <span className="ml-2 text-xs text-destructive">{selected.error}</span>}
            </dd>
          </dl>
          <pre className="mt-5 font-sans text-sm leading-relaxed whitespace-pre-wrap text-foreground/90">{selected.body}</pre>
          {selected.ics && (
            <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border bg-surface p-4">
              <Paperclip className="size-5 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">invite.ics</span>
                <span className="block text-xs text-muted-foreground">
                  {selected.method === "CANCEL" ? "Отмена встречи — календарь удалит её" : "Приглашение — встреча добавится в календарь"}
                </span>
              </span>
              <Button size="sm" asChild>
                <a href={`/api/mail/${selected.id}/ics`} download>
                  <CalendarPlus /> {selected.method === "CANCEL" ? "Обновить календарь" : "Добавить в календарь"}
                </a>
              </Button>
              {selected.bookingId && (
                <Button size="sm" variant="outline" asChild>
                  <Link href={`/my?booking=${selected.bookingId}`}>
                    <ExternalLink /> Открыть встречу
                  </Link>
                </Button>
              )}
            </div>
          )}
        </article>
      )}
    </div>
  );
}
