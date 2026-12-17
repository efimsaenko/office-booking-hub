"use client";

import { AlertTriangle, Box, CheckCircle2, ChevronDown, Loader2, MapPin, Printer } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { isPrinterProblem, issueOwnerRole, PRINT_GUIDE, PRINTER_ISSUES, PRINTER_STATUSES } from "@/domain/printers";
import { formatDayShort, formatTime, localDateKey, todayKey } from "@/domain/time";
import type { PrinterDto } from "@/lib/types";
import { cn } from "@/lib/utils";
import { reportPrinterIssueAction, resolvePrinterAction } from "@/server/actions/office-actions";
import { useOffice } from "@/features/shell/office-context";

const TONE_DOT = { free: "bg-free", soon: "bg-soon", busy: "bg-busy" } as const;

export function PrinterStatusBadge({ printer }: { printer: PrinterDto }) {
  const status = PRINTER_STATUSES[printer.status];
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-xs font-semibold">
      <span className={cn("size-2 rounded-full", TONE_DOT[status.tone])} aria-hidden="true" />
      {status.label}
    </span>
  );
}

function whenLabel(ms: number): string {
  return localDateKey(ms) === todayKey(Date.now()) ? `в ${formatTime(ms)}` : `${formatDayShort(ms)}, ${formatTime(ms)}`;
}

/** Принтер: где стоит, работает ли сейчас, сообщить о проблеме или отметить, что исправлено. */
export function PrinterCard({ printer, compact = false }: { printer: PrinterDto; compact?: boolean }) {
  const { me, peopleById } = useOffice();
  const [pending, startTransition] = useTransition();
  const problem = isPrinterProblem(printer.status);
  const is3d = printer.id.endsWith("-3d");
  const Icon = is3d ? Box : Printer;
  const steps = is3d ? [
    "Подготовьте модель в STL или 3MF и проверьте размеры в миллиметрах.",
    "Согласуйте материал и время печати с ИТ-поддержкой. Для первого запуска попросите сотрудника помочь.",
    "В программе подготовки печати выберите профиль устройства и материала. Проверьте слои и расчётное время.",
    "Запустите задание вместе с ответственным. Дождитесь окончания печати и остывания платформы перед снятием модели.",
  ] : PRINT_GUIDE[0].steps;
  const reporter = printer.statusUpdatedBy ? peopleById.get(printer.statusUpdatedBy) : undefined;
  const owner = peopleById.get(issueOwnerRole(printer.status) === "it" ? printer.itOwnerId : printer.officeOwnerId);
  const canResolve =
    problem && (me.appRole === "admin" || [printer.officeOwnerId, printer.itOwnerId, printer.statusUpdatedBy].includes(me.id));

  const run = (action: () => Promise<{ ok: true; message?: string } | { ok: false; error: string }>) =>
    startTransition(async () => {
      const result = await action();
      if (result.ok) toast.success(result.message);
      else toast.error(result.error);
    });

  return (
    <article
      id={`printer-${printer.id}`}
      aria-label={`Принтер «${printer.name}»`}
      className={cn("scroll-mt-24 rounded-[1.75rem] border bg-card p-5", problem && "border-soon/60", compact && "border-0 p-0")}
    >
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-surface" aria-hidden="true">
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-bold">{printer.name}</h3>
          <p className="text-sm text-muted-foreground">
            {printer.location} · {printer.floorLevel} этаж
          </p>
          <div className="mt-2">
            <PrinterStatusBadge printer={printer} />
          </div>
        </div>
      </div>

      <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Возможности">
        {printer.features.map((f) => (
          <li key={f} className="rounded-full border px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
            {f}
          </li>
        ))}
      </ul>

      <details open={compact} className="mt-3 rounded-2xl bg-surface p-3 text-sm">
        <summary className="cursor-pointer font-semibold">{is3d ? "Как напечатать 3D-модель" : "Как распечатать документ"}</summary>
        <ol className="mt-2 list-decimal space-y-2 pl-5">
          {steps.map(step => <li key={step}>{step}</li>)}
        </ol>
        <Link className="mt-3 inline-block font-semibold text-brand-text underline" href={`/people/${printer.itOwnerId}`}>
          ИТ-поддержка · {peopleById.get(printer.itOwnerId)?.fullName}
        </Link>
      </details>

      {problem && printer.statusUpdatedAt && (
        <p className="mt-3 flex items-start gap-2 rounded-2xl bg-surface px-3 py-2 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-soon" aria-hidden="true" />
          <span>
            {printer.ticket && <strong>Заявка №{printer.ticket} · </strong>}Сообщили {whenLabel(printer.statusUpdatedAt)}
            {reporter ? ` — ${reporter.fullName}` : ""}. Чинит: {owner?.fullName ?? "ответственный"}.
            {printer.status === "no_paper" && " Бумага A4 — в шкафу под принтером."}
          </span>
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {!compact && (
          <Button asChild variant="outline" size="sm">
            <Link href={`/map?focus=printer:${printer.id}`}>
              <MapPin /> На карте
            </Link>
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <AlertTriangle />} Сообщить о проблеме <ChevronDown />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>Что случилось?</DropdownMenuLabel>
            {PRINTER_ISSUES.filter(issue => !is3d || issue === "offline").map((issue) => (
              <DropdownMenuItem key={issue} onSelect={() => run(() => reportPrinterIssueAction({ printerId: printer.id, status: issue }))}>
                {PRINTER_STATUSES[issue].label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        {canResolve && (
          <Button size="sm" disabled={pending} onClick={() => run(() => resolvePrinterAction({ printerId: printer.id }))}>
            <CheckCircle2 /> Исправлено
          </Button>
        )}
      </div>
    </article>
  );
}
