"use client";

import { CalendarClock, Lightbulb, Loader2, Repeat, Sparkles, Wand2 } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { MEETING_TYPES, meetingType, type MeetingTypeId } from "@/domain/catalog";
import { describeRule, WEEKDAY_SHORT } from "@/domain/recurrence";
import { DateShortcuts, RoomSchedule } from "./room-schedule";
import { todayKey, addDaysKey, minutesOfDay, weekdayOf, formatRange } from "@/domain/time";
import { readableShade } from "@/lib/color";
import { cn } from "@/lib/utils";
import { createBookingAction } from "@/server/actions/booking-actions";
import { findTimeAction, type TimeOption } from "@/server/actions/planning-actions";
import { useOffice } from "@/features/shell/office-context";
import type { BookingPrefill, DurationTips } from "./booking-provider";
import { MeetingTypeIcon } from "./meeting-type";
import { ParticipantsPicker } from "./participants-picker";
import { RoomField } from "./room-field";
import { defaultSlot, TIME_OPTIONS } from "./time-options";

type Props = {
  open: boolean;
  prefill: BookingPrefill;
  onOpenChange: (open: boolean) => void;
  durationTips: DurationTips;
};

interface FormState {
  title: string;
  typeId: MeetingTypeId;
  roomId: string | null;
  dateKey: string;
  startMin: number;
  endMin: number;
  participantIds: string[];
  agenda: string;
  departmentId: string;
  repeat: boolean;
  weekdays: number[];
  count: number;
}

const DURATIONS = [15, 30, 60, 90];

export function BookingDialog({ open, prefill, onOpenChange, durationTips }: Props) {
  const { me, departments, roomsById } = useOffice();
  const [form, setForm] = useState<FormState>(() => {
    const slot = defaultSlot(Date.now());
    const dateKey = prefill.dateKey ?? slot.dateKey;
    const startMin = prefill.startMin ?? slot.startMin;
    return {
      title: prefill.title ?? "",
      typeId: prefill.typeId ?? "sync",
      roomId: prefill.roomId ?? null,
      dateKey,
      startMin,
      endMin: prefill.endMin ?? Math.min(startMin + 60, 21 * 60),
      participantIds: prefill.participantIds ?? [],
      agenda: prefill.agenda ?? "",
      departmentId: me.departmentId,
      repeat: false,
      weekdays: [weekdayOf(dateKey)],
      count: 8,
    };
  });
  const [error, setError] = useState<{ message: string; details?: string[] } | null>(null);
  const [timeOptions, setTimeOptions] = useState<TimeOption[] | null>(null);
  const [pending, startTransition] = useTransition();
  const [searching, startSearch] = useTransition();
  const update = (patch: Partial<FormState>) => {
    setError(null);
    setForm((f) => ({ ...f, ...patch }));
  };
  const type = meetingType(form.typeId);
  const duration = form.endMin - form.startMin;
  const tip = durationTips[form.typeId];
  const attendees = Math.max(form.participantIds.length + 1, prefill.attendees ?? 0);
  const rule = useMemo(() => ({ weekdays: form.weekdays, count: form.count }), [form.weekdays, form.count]);

  const submit = () =>
    startTransition(async () => {
      const result = await createBookingAction({
        roomId: form.roomId,
        title: form.title,
        typeId: form.typeId,
        agenda: form.agenda,
        dateKey: form.dateKey,
        startMin: form.startMin,
        endMin: form.endMin,
        participantIds: form.participantIds,
        departmentId: form.departmentId,
        recurrence: form.repeat ? { ...rule, intervalWeeks: 1 } : null,
        source: prefill.source ?? "web",
      });
      if (!result.ok) {
        setError({ message: result.error, details: result.details });
        return;
      }
      toast.success(result.message ?? "Встреча создана");
      onOpenChange(false);
    });

  const findTime = () =>
    startSearch(async () => {
      const result = await findTimeAction({
        participantIds: form.participantIds,
        dateKey: form.dateKey,
        durationMin: Math.max(15, duration),
        equipment: prefill.equipment ?? [],
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setTimeOptions(result.data);
    });

  const applyTime = (option: TimeOption) => {
    update({
      startMin: minutesOfDay(option.start),
      endMin: minutesOfDay(option.end) || 24 * 60,
      roomId: option.room?.roomId ?? form.roomId,
    });
    setTimeOptions(null);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">Новая встреча</DialogTitle>
          <DialogDescription>
            Участники получат приглашение с типом встречи и повесткой — все будут понимать, зачем собираемся.
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {form.roomId && <div className="space-y-3">
            <h3 className="font-bold">{roomsById.get(form.roomId)?.name} · {roomsById.get(form.roomId)?.floorLevel} этаж</h3>
            <DateShortcuts date={form.dateKey} change={dateKey => update({dateKey, weekdays:[weekdayOf(dateKey)]})} />
            <RoomSchedule key={form.roomId + form.dateKey} room={form.roomId} date={form.dateKey} from={form.startMin} to={form.endMin} />
          </div>}
          <div className="space-y-2">
            <Label htmlFor="booking-title">Название</Label>
            <Input
              id="booking-title"
              autoFocus
              value={form.title}
              onChange={(e) => update({ title: e.target.value })}
              placeholder={form.typeId === "planning" ? "Например: Планерка продукта" : "О чём встреча?"}
              className="h-11 text-base"
              required
              minLength={2}
            />
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Тип встречи</legend>
            <div className="flex flex-wrap gap-1.5" role="radiogroup">
              {MEETING_TYPES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={form.typeId === t.id}
                  onClick={() => update({ typeId: t.id })}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                    form.typeId === t.id
                      ? "border-transparent text-white"
                      : "bg-card hover:bg-surface",
                  )}
                  style={form.typeId === t.id ? { backgroundColor: readableShade(t.color) } : undefined}
                >
                  <MeetingTypeIcon typeId={t.id} className="size-4" />
                  {t.label}
                </button>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">{type.description}</p>
          </fieldset>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1.3fr_1fr_1fr]">
            <div className="space-y-2">
              <Label htmlFor="booking-date">Дата</Label>
              <Input
                id="booking-date" min={todayKey()} max={addDaysKey(todayKey(),60)}
                type="date"
                value={form.dateKey}
                onChange={(e) => e.target.value && update({ dateKey: e.target.value, weekdays: [weekdayOf(e.target.value)] })}
              />
            </div>
            <TimeSelect
              label="Начало"
              value={form.startMin}
              onChange={(v) => update({ startMin: v, endMin: Math.min(v + Math.max(duration, 15), 21 * 60) })}
            />
            <TimeSelect label="Конец" value={form.endMin} onChange={(v) => update({ endMin: v })} min={form.startMin + 15} />
          </div>
          <div className="-mt-2 flex flex-wrap items-center gap-1.5">
            {DURATIONS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => update({ endMin: Math.min(form.startMin + d, 21 * 60) })}
                className={cn(
                  "rounded-full px-2.5 py-1 text-xs font-semibold transition-colors",
                  duration === d ? "bg-foreground text-background" : "bg-surface text-muted-foreground hover:text-foreground",
                )}
              >
                {d < 60 ? `${d} мин` : `${d / 60} ч`.replace(".5", ",5")}
              </button>
            ))}
          </div>
          {tip && duration !== tip.suggestedMin && (
            <p className="-mt-2 flex items-start gap-2 rounded-2xl bg-brand-soft/50 px-3 py-2 text-sm" role="note">
              <Lightbulb className="mt-0.5 size-4 shrink-0 text-brand-text" aria-hidden="true" />
              <span>
                {tip.tip}.{" "}
                <button
                  type="button"
                  className="font-semibold text-brand-text underline-offset-2 hover:underline"
                  onClick={() => update({ endMin: Math.min(form.startMin + tip.suggestedMin, 21 * 60) })}
                >
                  Поставить {tip.suggestedMin} мин
                </button>
              </span>
            </p>
          )}

          <div className="space-y-2">
            <Label>Участники</Label>
            <ParticipantsPicker value={form.participantIds} onChange={(ids) => update({ participantIds: ids })} />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={form.participantIds.length === 0 || searching}
                onClick={findTime}
              >
                {searching ? <Loader2 className="animate-spin" /> : <Wand2 />} Когда все свободны?
              </Button>
              {form.participantIds.length === 0 && (
                <span className="text-xs text-muted-foreground">Добавьте участников — подберём общее время</span>
              )}
            </div>
            {timeOptions && (
              <div className="rounded-2xl bg-surface p-3">
                <p className="mb-2 text-xs font-semibold text-muted-foreground">
                  {timeOptions.length > 0 ? "Все свободны — выберите слот:" : "В этот день общего окна нет — попробуйте другую дату"}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {timeOptions.map((o) => (
                    <button
                      key={o.start}
                      type="button"
                      onClick={() => applyTime(o)}
                      className="rounded-xl border bg-card px-3 py-1.5 text-left text-sm hover:border-primary"
                    >
                      <span className="font-semibold tabular">{formatRange(o.start, o.end)}</span>
                      {o.room && <span className="block text-xs text-muted-foreground">«{o.room.name}», {o.room.floorLevel} эт.</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <RoomField
            roomId={form.roomId}
            onChange={(roomId) => update({ roomId })}
            query={{ dateKey: form.dateKey, startMin: form.startMin, endMin: form.endMin, attendees, equipment: prefill.equipment ?? [] }}
          />

          <div className="space-y-2">
            <Label htmlFor="booking-agenda">Повестка</Label>
            <Textarea
              id="booking-agenda"
              value={form.agenda}
              onChange={(e) => update({ agenda: e.target.value })}
              placeholder="Цель встречи и что нужно подготовить — участники увидят это в приглашении и на карте"
              rows={3}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Чья встреча</Label>
              <Select value={form.departmentId} onValueChange={(departmentId) => update({ departmentId })}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {departments.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 rounded-2xl bg-surface p-3">
              <label className="flex items-center justify-between gap-2 text-sm font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <Repeat className="size-4" /> Повторять
                </span>
                <Switch checked={form.repeat} onCheckedChange={(repeat) => update({ repeat })} />
              </label>
              {form.repeat && (
                <div className="space-y-2">
                  <div className="flex gap-1">
                    {WEEKDAY_SHORT.slice(0, 5).map((label, i) => {
                      const day = i + 1;
                      const active = form.weekdays.includes(day);
                      return (
                        <button
                          key={label}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            update({
                              weekdays: active
                                ? form.weekdays.filter((d) => d !== day)
                                : [...form.weekdays, day].sort(),
                            })
                          }
                          className={cn(
                            "size-8 rounded-full text-xs font-semibold",
                            active ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground",
                          )}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  <Select value={String(form.count)} onValueChange={(v) => update({ count: Number(v) })}>
                    <SelectTrigger size="sm" className="w-full bg-card">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[4, 8, 12, 26].map((n) => (
                        <SelectItem key={n} value={String(n)}>
                          {n} встреч
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    {form.weekdays.length > 0 ? describeRule(rule) : "Выберите дни недели"}
                  </p>
                </div>
              )}
            </div>
          </div>

          {error && (
            <Alert variant="destructive">
              <CalendarClock />
              <AlertTitle>{error.message}</AlertTitle>
              {error.details && error.details.length > 0 && (
                <AlertDescription>
                  <ul className="list-disc pl-4">
                    {error.details.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                </AlertDescription>
              )}
            </Alert>
          )}

          <DialogFooter className="items-center gap-3 sm:justify-between">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Sparkles className="size-3.5 text-brand" />
              Если никто не отметится за 10 минут после начала, комната освободится для коллег
            </p>
            <Button type="submit" size="lg" className="px-6" disabled={pending || (form.repeat && form.weekdays.length === 0)}>
              {pending && <Loader2 className="animate-spin" />}
              {form.repeat ? "Создать серию" : "Забронировать"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TimeSelect({
  label,
  value,
  onChange,
  min = 0,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
        <SelectTrigger className="w-full tabular">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="max-h-72">
          {TIME_OPTIONS.filter((o) => o.value >= min).map((o) => (
            <SelectItem key={o.value} value={String(o.value)} className="tabular">
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
