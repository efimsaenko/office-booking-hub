"use client";

import { CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { formatTime } from "@/domain/time";
import { checkInAction } from "@/server/actions/booking-actions";

type Props = { bookingId: string; available: boolean; checkedInAt: number | null };

export function CheckinButton({ bookingId, available, checkedInAt }: Props) {
  const [state, setState] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const done = state?.ok ? state.message : checkedInAt ? `Отметка есть с ${formatTime(checkedInAt)} — переговорка закреплена` : null;

  if (done) {
    return (
      <div className="space-y-4 text-center">
        <CheckCircle2 className="mx-auto size-16 text-brand" />
        <p className="text-xl font-bold">{done}</p>
        <Button asChild variant="outline"><Link href="/my">Мои встречи</Link></Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Button
        size="lg"
        className="h-14 w-full text-lg"
        disabled={!available || pending}
        onClick={() =>
          startTransition(async () => {
            const result = await checkInAction({ id: bookingId });
            setState(result.ok ? { ok: true, message: result.message ?? "Отметка принята" } : { ok: false, message: result.error });
          })
        }
      >
        {pending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Я на месте
      </Button>
      {!available && <p className="text-center text-sm text-muted-foreground">Отметка доступна за 10 минут до начала и до конца встречи</p>}
      {state && !state.ok && <p className="text-center text-sm font-medium text-destructive">{state.message}</p>}
    </div>
  );
}
