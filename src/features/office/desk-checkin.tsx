"use client";

import { CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { checkInDeskAction } from "@/server/actions/desk-actions";

/** Кнопка на странице места по QR: «Я на месте» для своей брони или «Занять» для свободного места. */
export function DeskCheckinButton({ deskId, label }: { deskId: string; label: string }) {
  const [state, setState] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  if (state?.ok) {
    return (
      <div className="space-y-4 text-center" role="status">
        <CheckCircle2 className="mx-auto size-16 text-brand-text" aria-hidden="true" />
        <p className="text-xl font-bold">{state.message}</p>
        <Button asChild variant="outline">
          <Link href="/desks">Мои брони мест</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Button
        size="lg"
        className="h-14 w-full text-lg"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await checkInDeskAction({ deskId });
            setState(result.ok ? { ok: true, message: result.message ?? "Готово" } : { ok: false, message: result.error });
          })
        }
      >
        {pending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} {label}
      </Button>
      {state && !state.ok && <p className="text-center text-sm font-medium text-destructive">{state.message}</p>}
    </div>
  );
}
