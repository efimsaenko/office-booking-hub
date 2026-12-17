"use client";

import { CalendarCheck2, Loader2, MapPin } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { atLocal, formatDayShort, formatTime } from "@/domain/time";
import type { PersonDto, TopicDto } from "@/lib/types";
import { cn } from "@/lib/utils";
import { bookAppointmentAction, specialistSlotsAction, type SlotOption } from "@/server/actions/planning-actions";

const NO_TOPIC = "none";

type Props = {
  host: PersonDto;
  topics: TopicDto[];
  workdays: string[];
  initialTopicId?: string | null;
};

/** Запись к специалисту: день → свободный слот → тема → готово. Комната рядом подбирается сама. */
export function AppointmentBooker({ host, topics, workdays, initialTopicId }: Props) {
  const [dateKey, setDateKey] = useState(workdays[0] ?? "");
  const [slots, setSlots] = useState<SlotOption[] | null>(null);
  const [start, setStart] = useState<number | null>(null);
  const [topicId, setTopicId] = useState<string>(initialTopicId ?? topics[0]?.id ?? NO_TOPIC);
  const [note, setNote] = useState("");
  const [done, setDone] = useState<{ message: string; roomName: string | null } | null>(null);
  const [loading, startLoading] = useTransition();
  const [pending, startBooking] = useTransition();

  const loadSlots = useCallback(
    (key: string) =>
      startLoading(async () => {
        setStart(null);
        const result = await specialistSlotsAction({ hostId: host.id, dateKey: key });
        if (!result.ok) {
          toast.error(result.error);
          setSlots([]);
          return;
        }
        setSlots(result.data);
      }),
    [host.id],
  );

  useEffect(() => {
    if (dateKey) loadSlots(dateKey);
  }, [dateKey, loadSlots]);

  const submit = () => {
    if (start === null) return;
    startBooking(async () => {
      const result = await bookAppointmentAction({
        hostId: host.id,
        topicId: topicId === NO_TOPIC ? null : topicId,
        start,
        note,
      });
      if (!result.ok) {
        toast.error(result.error);
        loadSlots(dateKey);
        return;
      }
      toast.success(result.message);
      setDone({ message: result.message ?? "Вы записаны", roomName: result.data.roomName });
    });
  };

  if (workdays.length === 0) {
    return <p className="text-sm text-muted-foreground">У специалиста пока нет часов приёма — напишите напрямую.</p>;
  }

  if (done) {
    return (
      <div className="rounded-3xl bg-accent p-6 text-accent-foreground">
        <CalendarCheck2 className="size-8" />
        <p className="mt-3 text-lg font-bold">{done.message}</p>
        <p className="mt-1 text-sm">
          Встреча появилась в «Моих встречах», специалист уже получил уведомление.
          {done.roomName && " Переговорка подобрана рядом с рабочим местом специалиста."}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button asChild><Link href="/my">Мои встречи</Link></Button>
          <Button variant="outline" asChild><Link href={`/map?focus=person:${host.id}&route=1`}><MapPin /> Как найти</Link></Button>
        </div>
      </div>
    );
  }

  const freeSlots = slots?.filter((s) => s.isFree) ?? [];

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Label>День приёма</Label>
        <div className="flex flex-wrap gap-1.5">
          {workdays.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setDateKey(key)}
              aria-pressed={key === dateKey}
              className={cn(
                "rounded-2xl border px-3 py-2 text-sm font-semibold transition-colors",
                key === dateKey ? "border-foreground bg-foreground text-background" : "bg-card hover:border-foreground/30",
              )}
            >
              {formatDayShort(atLocal(key, 12 * 60))}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <Label>Свободное время</Label>
        {loading || slots === null ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Смотрим расписание…</p>
        ) : slots.length === 0 ? (
          <p className="text-sm text-muted-foreground">В этот день приёма нет</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {slots.map((s) => (
              <button
                key={s.start}
                type="button"
                disabled={!s.isFree}
                onClick={() => setStart(s.start)}
                aria-pressed={start === s.start}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-sm font-semibold tabular transition-colors",
                  !s.isFree && "cursor-not-allowed border-dashed text-muted-foreground/50 line-through",
                  s.isFree && start !== s.start && "hover:border-brand",
                  start === s.start && "border-primary bg-primary text-primary-foreground",
                )}
              >
                {formatTime(s.start)}
              </button>
            ))}
          </div>
        )}
        {slots && slots.length > 0 && freeSlots.length === 0 && (
          <p className="text-sm text-muted-foreground">Все слоты заняты — выберите другой день</p>
        )}
      </div>

      {topics.length > 0 && (
        <div className="space-y-2">
          <Label>С каким вопросом</Label>
          <Select value={topicId} onValueChange={setTopicId}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              {topics.map((t) => (
                <SelectItem key={t.id} value={t.id}>{t.title}</SelectItem>
              ))}
              <SelectItem value={NO_TOPIC}>Другой вопрос</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="appointment-note">Коротко о вопросе (необязательно)</Label>
        <Textarea
          id="appointment-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          placeholder="Чтобы специалист подготовился заранее"
        />
      </div>

      <Button size="lg" disabled={start === null || pending} onClick={submit} className="px-6">
        {pending && <Loader2 className="animate-spin" />}
        {start === null ? "Выберите время" : `Записаться на ${formatTime(start)}`}
      </Button>
    </div>
  );
}
