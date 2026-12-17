"use client";
import { useEffect, useState, useTransition, useSyncExternalStore } from "react";
import { CalendarPlus, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useOffice } from "@/features/shell/office-context";
import { DateShortcuts } from "@/features/booking/room-schedule";
import { nextWorkday, TIME_OPTIONS } from "@/features/booking/time-options";
import { addDaysKey, minutesOfDay, minutesToLabel, todayKey, weekdayOf } from "@/domain/time";
import { bookDeskAction } from "@/server/actions/desk-actions";
import { deskScheduleAction, inviteDeskAction, massageAction } from "@/server/actions/resource-actions";

export const periods = [["Весь день", 480, 1260], ["Утро", 480, 780], ["После обеда", 780, 1080], ["Вечер", 1080, 1260]] as const;
export type Period = { from:number; to:number };
export function PeriodPicker({ value, change }: { value:Period; change:(period:Period)=>void }) {
  return <div className="space-y-3">
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {periods.map(([name,from,to]) => <button key={name} type="button" aria-pressed={from === value.from && to === value.to}
        className="rounded-xl border bg-card px-2 py-2 text-sm font-semibold hover:border-brand aria-pressed:border-brand aria-pressed:bg-brand-soft aria-pressed:text-brand-text"
        onClick={() => change({from,to})}>{name}<span className="block text-xs font-normal tabular-nums">{minutesToLabel(from)}–{minutesToLabel(to)}</span></button>)}
    </div>
    <div className="flex items-center gap-3">
      {(["from","to"] as const).map(k => <label key={k} className="flex flex-1 items-center gap-2 text-sm">{k === "from" ? "С" : "До"}
        <select className="h-10 w-full rounded-xl border bg-card px-2" value={value[k]} onChange={e => {
          const n = Number(e.target.value);
          change(k === "from" ? { from:n,to:n>=value.to ? Math.min(n+60,1260) : value.to } : {...value,to:n});
        }}>{TIME_OPTIONS.filter(t => k === "from" ? t.value < 1260 : t.value > value.from).map(t => <option value={t.value} key={t.value}>{t.label}</option>)}</select>
      </label>)}
    </div>
  </div>;
}

export function InviteNeighbor({ booking }: { booking:string }) {
  const { people, me } = useOffice();
  const [sent,setSent]=useState<string[]>([]);
  const [colleague,setColleague] = useState("");
  const invited=sent.includes(booking+":"+colleague);
  const [pending,run] = useTransition();
  const sorted = people.filter(p => p.id !== me.id).sort((a,b) => Number(b.departmentId === me.departmentId)-Number(a.departmentId === me.departmentId));
  return <div className="grid gap-2 rounded-2xl bg-surface p-3">
    <strong className="flex items-center gap-2 text-sm"><UsersRound size={17}/>Позвать коллегу сесть рядом</strong>
    <p className="text-xs text-muted-foreground">Предложим ближайшее свободное место. Коллега сам подтвердит бронь.</p>
    <select aria-label="Коллега" className="h-10 min-w-0 rounded-xl border bg-card px-2 text-sm" value={colleague} onChange={e=>setColleague(e.target.value)}>
      <option value="">Выберите коллегу</option>
      {sorted.map(p=><option key={p.id} value={p.id}>{p.fullName} · {p.departmentId === me.departmentId ? "мой отдел" : p.position}</option>)}
    </select>
    <Button disabled={!colleague || pending || invited} size="sm" onClick={()=>run(async()=>{
      const result=await inviteDeskAction(booking,colleague);
      if(result.startsWith("Приглашение")) setSent(old=>[...old,booking+":"+colleague]);
      toast.info(result);
    })}>{invited ? "Приглашение отправлено" : "Отправить приглашение"}</Button>
  </div>;
}

const subscribeReady=()=>()=>{};
export function ResourceDialog({ id, massage=false, day, initial, label }: { id:string; massage?:boolean; day?:string; initial?:Period; label?:string }) {
  const { me, desksById } = useOffice();
  const ready=useSyncExternalStore(subscribeReady,()=>true,()=>false);
  const [openedAt,setOpenedAt] = useState(Date.now);
  const [open,setOpen] = useState(false);
  const [date,setDate] = useState("");
  const [period,setPeriod] = useState({from:480,to:1260});
  const [count,setCount] = useState(1);
  const [error,setError] = useState("");
  const [done,setDone] = useState("");
  const [pending,run] = useTransition();
  const [schedule,setSchedule] = useState<Awaited<ReturnType<typeof deskScheduleAction>>>([]);
  useEffect(()=>{
    if (!open || massage || !date) return;
    let active=true;
    deskScheduleAction(date).then(list=>{if(active)setSchedule(list);}).catch(()=>{if(active)setError("Не удалось загрузить занятость. Повторите попытку.");});
    return ()=>{active=false;};
  },[date,open,massage]);
  const {from,to} = period;
  const occupied = schedule.filter(b=>b.deskId===id);
  const conflict = schedule.find(b=>(b.deskId === id || b.employeeId === me.id) && b.startMin < to && b.endMin > from);
  const issue = !date ? "Выберите дату" : (!massage || count>1) && weekdayOf(date)>5 ? "Выберите рабочий день" :
    date === todayKey() && minutesOfDay(openedAt) >= to ? "Это время уже прошло" :
    conflict ? (conflict.employeeId === me.id ? `Ваше место ${desksById.get(conflict.deskId)?.label ?? conflict.deskId} · ${minutesToLabel(conflict.startMin)}–${minutesToLabel(conflict.endMin)}` : "Это место уже занято") : error;
  const desk = desksById.get(id);
  function save() {
    run(async()=>{
      if (massage) {
        const response = await massageAction({id,date,from,to,count});
        if (response.error) setError(response.error);
        else { toast.success(response.message); setOpen(false); }
      } else {
        const response = await bookDeskAction({ deskId:id,dateKey:date,startMin:from,endMin:to });
        if (!response.ok) setError(response.error);
        else { setDone(response.data.id); toast.success(response.message); }
      }
    });
  }
  return <Dialog open={open} onOpenChange={v=>{
    if (v) {
      const now = Date.now(), today = todayKey(now);
      setOpenedAt(now);
      setDate(day ?? (weekdayOf(today)>5 || minutesOfDay(now)>=(massage?780:1260) ? nextWorkday(today) : today));
      setPeriod(initial ?? (massage ? {from:780,to:840} : {from:480,to:1260}));
      setSchedule([]);setError("");setDone("");setCount(1);
    }
    setOpen(v);
  }}>
    <DialogTrigger asChild><Button disabled={!ready} className="w-full"><CalendarPlus />{label ?? (massage ? "Записаться на тренажёр" : "Выбрать день и время")}</Button></DialogTrigger>
    <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
      <DialogTitle>{done ? "Место забронировано" : massage ? "Массажный тренажёр" : "Место " + desk?.label + " · " + desk?.floorLevel + " этаж"}</DialogTitle>
      <DialogDescription>{done ? date + " · " + minutesToLabel(from) + "–" + minutesToLabel(to) : "Московское время · " + (massage ? "до 4 часов за сеанс" : "до двух недель вперёд")}</DialogDescription>
      {done ? <><InviteNeighbor booking={done}/><Button onClick={()=>setOpen(false)}>Готово</Button></> : <>
        <DateShortcuts date={date} change={d=>{setDate(d);setSchedule([]);setError("");}} />
        <input aria-label="Дата записи" type="date" className="h-10 rounded-xl border bg-card px-3" min={todayKey()} max={addDaysKey(todayKey(),massage?60:14)} value={date} onChange={e=>{setDate(e.target.value);setSchedule([]);setError("");}} />
        <PeriodPicker value={period} change={v=>{setPeriod(v);setError("");}} />
        {massage ? <label className="grid gap-2">Повторять<select className="h-10 rounded-xl border bg-card px-3" value={count} onChange={e=>{setCount(Number(e.target.value));setError("");}}>
          <option value="1">Один раз</option>{[5,10,15,20].map(n=><option key={n} value={n}>Каждый будний день · {n} записей</option>)}
        </select></label> : <>
          {occupied.length>0 && <p className="text-sm">Занято · {occupied.map(b=>minutesToLabel(b.startMin)+"–"+minutesToLabel(b.endMin)).join(", ")}</p>}
          <p className="text-xs text-muted-foreground">До 10:00 в день брони нажмите «Приду» в разделе «Мои брони мест». Подтверждение открывается в 18:00 предыдущего рабочего дня. На месте отсканируйте QR-код в первые 15 минут брони.</p>
        </>}
        {issue && <p role="alert" className="rounded-xl bg-amber-100 p-3 text-amber-950">{issue}{conflict?.employeeId===me.id && <a className="block font-semibold underline" href={`/desks?desk=${conflict.deskId}&date=${date}&from=${conflict.startMin}&to=${conflict.endMin}`}>Открыть мою бронь</a>}</p>}
        <Button disabled={pending || !!issue} onClick={save}>{count>1 ? "Подтвердить серию" : "Подтвердить бронь"}</Button>
      </>}
    </DialogContent>
  </Dialog>;
}
