"use client";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useOffice } from "@/features/shell/office-context";
import { cancelBookingAction } from "@/server/actions/booking-actions";
import { simultaneousRooms } from "@/domain/booking-rules";
import { addDaysKey, atLocal, formatRange, isDateKey, todayKey, weekdayOf } from "@/domain/time";
import { joinAction, respondAction, scheduleAction, cancelMassageAction } from "@/server/actions/resource-actions";

export function JoinButton({ id }: { id: string }) {
  const [pending, run] = useTransition();
  const { joins } = useOffice();
  const [sentId,setSentId] = useState("");
  const state = joins.get(id);
  const sent = sentId === id || Boolean(state);
  return <Button type="button" size="sm" variant="outline" disabled={pending || sent} onClick={() => run(async () => {
    const message = await joinAction(id);
    if (message.includes("отправлен")) setSentId(id);
    toast.info(message);
  })}>{state === "declined" ? "Запрос отклонён" : state === "approved" ? "Вы участвуете" : sent ? "Запрос отправлен" : "Запросить участие"}</Button>;
}

export function CancelRoom({ id, onDone }: { id:string; onDone?:()=>void }) {
  const [ask,setAsk] = useState(false);
  const [pending,run] = useTransition();
  if (!ask) return <Button type="button" size="sm" variant="outline" onClick={()=>setAsk(true)}>Отменить бронь</Button>;
  return <div className="flex flex-wrap items-center gap-2 text-sm"><span>Отменить эту встречу?</span>
    <Button type="button" size="sm" variant="destructive" disabled={pending} onClick={()=>run(async()=>{
      const result = await cancelBookingAction({id,scope:"one"});
      if (!result.ok) toast.error(result.error);
      else {toast.success("Бронь отменена");onDone?.();}
      setAsk(false);
    })}>Да, отменить</Button>
    <Button type="button" size="sm" variant="ghost" onClick={()=>setAsk(false)}>Оставить</Button>
  </div>;
}

export function Respond({ id, massage }: { id: string; massage: boolean }) {
  const [pending, run] = useTransition();
  if (massage) return <Button size="sm" variant="outline" disabled={pending} onClick={() => run(async () => {
    await cancelMassageAction(id); toast.success("Запись отменена");
  })}>Отменить запись</Button>;
  return <div className="flex gap-2">{[true,false].map(v => <Button key={String(v)} size="sm" disabled={pending} variant={v ? "default" : "outline"}
    onClick={() => run(async () => { toast.info(await respondAction(id,v)); })}>{v ? "Добавить" : "Отклонить"}</Button>)}</div>;
}

export function DateShortcuts({ date, change }: { date: string; change: (key: string) => void }) {
  const today = todayKey();
  return <div className="flex flex-wrap gap-1.5">{["Сегодня","Завтра","Послезавтра"].map((label,i) => {
    const key = addDaysKey(today,i);
    return <Button size="sm" type="button" key={key} variant={date === key ? "default" : "outline"} onClick={() => change(key)}>{label}</Button>;
  })}</div>;
}

export function RoomSchedule({ date, room, from, to }: { date: string; room: string; from: number; to: number }) {
  const {me,departmentsById} = useOffice();
  const [now,setNow] = useState(Date.now);
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),30000); return ()=>clearInterval(timer);},[]);
  const [result, setResult] = useState<Awaited<ReturnType<typeof scheduleAction>> | null>();
  useEffect(() => {
    let current = true;
    scheduleAction(date,room).then(r => { if (current) setResult(r); }).catch(() => { if (current) setResult(null); });
    return () => { current = false; };
  },[date, room]);
  if (!isDateKey(date) || date < todayKey() || date > addDaysKey(todayKey(),60) || from >= to) return <p role="alert">Проверьте дату и время встречи.</p>;
  if (!result) return <p className="text-sm">{result === null ? "Не удалось получить график. Проверим при сохранении." : "Проверяем расписание…"}</p>;
  const slot = { start: atLocal(date,from), end: atLocal(date,to) };
  const here = result.filter(b => b.here);
  const busy = here.find(b => b.start < slot.end && b.end > slot.start);
  const mine = simultaneousRooms(result.filter(b => b.mine && !b.here),slot);
  return <section className="grid gap-2 rounded-2xl bg-surface p-3 text-sm" aria-live="polite">
    <strong className={busy ? "text-destructive" : "text-brand-text"}>{busy ? "Занято · " + formatRange(busy.start,busy.end) : slot.start < now - 300000 ? "Время уже прошло" : "Свободно · " + formatRange(slot.start,slot.end)}</strong>
    {busy && !busy.member && !busy.mine && busy.end > now && <JoinButton id={busy.id} />}
    {busy?.mine && busy.end > now && <CancelRoom key={busy.id} id={busy.id} onDone={()=>setResult(result.filter(b=>b.id!==busy.id))} />}
    {mine > 0 && departmentsById.get("aho")?.headId !== me.id && <p role="alert" className="rounded-xl bg-amber-100 p-3 text-amber-950">На это время у вас уже есть переговорная. Выберите другое время.</p>}
    {here.length > 0 && <p className="text-xs text-muted-foreground">Занятые интервалы · {here.map(b => formatRange(b.start,b.end)).join(" · ")}</p>}
  </section>;
}
export function weekMonday(date: string) { return addDaysKey(date,1-weekdayOf(date)); }

