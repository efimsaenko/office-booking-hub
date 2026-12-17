"use client";

import { CalendarSync, Check, Copy, Mail } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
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

type Props = {
  feedUrl: string;
  inboundUrl: string;
  roomMailboxes: { name: string; email: string }[];
  smtpConfigured: boolean;
};

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-xl bg-surface px-3 py-2 text-xs">{value}</code>
        <Button
          size="icon-sm"
          variant="outline"
          aria-label={`Скопировать: ${label}`}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setCopied(true);
              toast.success("Скопировано");
              window.setTimeout(() => setCopied(false), 1500);
            } catch {
              toast.error("Не удалось скопировать — выделите ссылку вручную");
            }
          }}
        >
          {copied ? <Check /> : <Copy />}
        </Button>
      </div>
    </div>
  );
}

/** Как хаб связан с почтой и календарём: подписка, письма-приглашения, приглашения из Outlook. */
export function CalendarSyncDialog({ feedUrl, inboundUrl, roomMailboxes, smtpConfigured }: Props) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="lg">
          <CalendarSync /> Подключить Outlook
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">Хаб ↔ почта и календарь</DialogTitle>
          <DialogDescription>Встречи хаба видны в Outlook, а приглашения из Outlook попадают в хаб.</DialogDescription>
        </DialogHeader>

        <section className="space-y-3">
          <h3 className="font-bold">1. Все встречи хаба — в вашем календаре</h3>
          <p className="text-sm text-muted-foreground">
            Outlook: «Добавить календарь» → «Из Интернета». Яндекс Календарь: «Импорт» → «По ссылке». Google: «Добавить по URL».
            Календарь обновляется сам.
          </p>
          <CopyField label="Личная ссылка (храните как пароль)" value={feedUrl} />
        </section>

        <section className="space-y-2">
          <h3 className="font-bold">2. Письмо с приглашением на каждую встречу</h3>
          <p className="text-sm text-muted-foreground">
            При брони, записи к специалисту и отмене участники получают письмо с файлом .ics — встреча сама появляется в календаре.{" "}
            {smtpConfigured
              ? "Почтовый сервер подключён: письма уходят в корпоративную почту."
              : "SMTP не настроен — в демо письма видны в разделе «Почта»."}
          </p>
          {!smtpConfigured && (
            <Button variant="ghost" size="sm" asChild>
              <Link href="/mail"><Mail /> Открыть «Почту»</Link>
            </Button>
          )}
        </section>

        <section className="space-y-3">
          <h3 className="font-bold">3. Встреча из Outlook → бронь в хабе</h3>
          <p className="text-sm text-muted-foreground">
            Пригласите переговорку как участника — адрес комнаты ниже. Или загрузите приглашение (.ics) кнопкой «Импорт из Outlook».
            Для автоматического режима почтовый сервер пересылает приглашения на адрес вебхука.
          </p>
          <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {roomMailboxes.map((r) => (
              <li key={r.email} className="flex items-center justify-between gap-2 rounded-xl bg-surface px-3 py-1.5 text-xs">
                <span className="font-semibold">«{r.name}»</span>
                <code className="truncate">{r.email}</code>
              </li>
            ))}
          </ul>
          <CopyField label="Вебхук для Exchange / Power Automate (POST text/calendar, Authorization: Bearer <токен из ссылки п.1>)" value={inboundUrl} />
        </section>
      </DialogContent>
    </Dialog>
  );
}
