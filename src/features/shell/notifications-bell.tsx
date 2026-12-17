"use client";

import { Bell, CalendarX2, Info, MailOpen, TimerOff, UserCheck } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { NotificationKind } from "@/db/schema";
import { formatDayShort, formatTime } from "@/domain/time";
import { cn } from "@/lib/utils";
import { markNotificationsReadAction } from "@/server/actions/session-actions";

export interface NotificationItem {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  href: string | null;
  createdAt: number;
  readAt: number | null;
}

const ICONS: Record<NotificationKind, typeof Bell> = {
  invite: MailOpen,
  cancel: CalendarX2,
  released: TimerOff,
  reminder: Bell,
  info: Info,
  booked: UserCheck,
};

export function NotificationsBell({ items, unread }: { items: NotificationItem[]; unread: number }) {
  const [open, setOpen] = useState(false);
  const [, startTransition] = useTransition();

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next && unread > 0) startTransition(() => markNotificationsReadAction());
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-lg" className="relative" aria-label={`Уведомления${unread ? `: ${unread} новых` : ""}`}>
          <Bell className="size-5" />
          {unread > 0 && (
            <span className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
              {unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="border-b px-4 py-3">
          <p className="font-semibold">Уведомления</p>
        </div>
        {items.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">Пока тихо</p>
        ) : (
          <ul className="max-h-96 divide-y overflow-y-auto">
            {items.map((n) => {
              const Icon = ICONS[n.kind] ?? Info;
              const content = (
                <div className={cn("flex gap-3 px-4 py-3 text-sm hover:bg-surface", !n.readAt && "bg-brand-soft/50")}>
                  <Icon className="mt-0.5 size-4 shrink-0 text-brand-text" />
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-semibold">{n.title}</p>
                    <p className="text-muted-foreground">{n.body}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDayShort(n.createdAt)}, {formatTime(n.createdAt)}
                    </p>
                  </div>
                </div>
              );
              return (
                <li key={n.id}>
                  {n.href ? (
                    <Link href={n.href} onClick={() => handleOpenChange(false)}>
                      {content}
                    </Link>
                  ) : (
                    content
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
