"use client";

import { startTransition, useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { bookDeskAction } from "@/server/actions/desk-actions";
import { Button } from "@/components/ui/button";
import type { DeskBookingDto } from "@/lib/types";

type Option = { id: string; name: string };
type Props = {
  people: Option[];
  desks: Option[];
  date: string;
  days: { key: string; label: string }[];
  office: string;
  team: string;
  bookings: DeskBookingDto[];
};

function minutes(value: string) {
  const [h,m] = value.split(":").map(Number);
  return h*60+m;
}
function clock(value: number) {
  return [Math.floor(value/60), value%60].map(n => String(n).padStart(2,"0")).join(":");
}

export function TeamShift({people, desks, date, days, office, team, bookings}: Props) {
  const router = useRouter();
  const [from,setFrom] = useState("09:00");
  const [to,setTo] = useState("18:00");
  const [member,setMember] = useState(people[0]?.id);
  const [result,submit,busy] = useActionState(async (_: string, data: FormData) => {
    const res = await bookDeskAction({...Object.fromEntries(data),startMin:minutes(String(data.get("from"))),endMin:minutes(String(data.get("to")))});
    return res.ok ? res.message ?? "Назначено" : res.error;
  },"");
  const overlaps = bookings.filter(b => b.startMin < minutes(to) && b.endMin > minutes(from));
  const free = desks.filter(d => !overlaps.some(b => b.deskId === d.id));
  const existing = overlaps.find(b => b.employeeId === member);
  const valid = minutes(from) < minutes(to);
  return <details className="rounded-2xl border bg-card p-4">
    <summary className="cursor-pointer font-semibold">Назначить смену команде</summary>
    <h2 className="my-3 font-semibold">{team} · {date}</h2>
    {!desks.length ? <p>В этом офисе нет мест вашего отдела. Выберите офис отдела.</p> :
    !people.length ? <p>В отделе нет других сотрудников.</p> :
    <form onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      startTransition(() => submit(data));
    }} className="grid gap-3 text-sm sm:grid-cols-3 [&_label]:grid [&_label]:min-w-0 [&_label]:gap-1 [&_input]:rounded-lg [&_select]:rounded-lg [&_input]:border [&_select]:border [&_input]:p-2 [&_select]:p-2 [&_select]:min-w-0">
      <label>День смены<select name="dateKey" value={date} onChange={e => router.push("/desks?office="+office+"&date="+e.target.value,{scroll:false})}>
        {days.map(d => <option key={d.key} value={d.key}>{d.label}</option>)}
      </select></label>
      <label>Начало<input name="from" type="time" min="08:00" max="20:45" step="900" value={from} onChange={e=>setFrom(e.target.value)} required/></label>
      <label>Конец<input name="to" type="time" min="08:15" max="21:00" step="900" value={to} onChange={e=>setTo(e.target.value)} required/></label>
      <label>Сотрудник<select required name="employeeId" value={member} onChange={e=>setMember(e.target.value)}>
        {people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>
      <label>Компьютерное место<select required name="deskId">
        {free.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
      </select></label>
      <Button disabled={busy || !valid || !!existing || !free.length} className="self-end">Назначить смену</Button>
      <p className="sm:col-span-3" aria-live="polite">{!valid ? "Проверьте время смены" : existing ?
        "У сотрудника уже есть место · "+clock(existing.startMin)+"–"+clock(existing.endMin) :
        free.length ? "Свободно на выбранное время · "+free.length+" из "+desks.length : "Все места заняты"}</p>
    </form>}
    <p role="status">{result}</p>
    <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {desks.map(d => {
        const slots = bookings.filter(b=>b.deskId===d.id).sort((a,b)=>a.startMin-b.startMin);
        return <li key={d.id} className="rounded-xl border p-3 text-sm">
          <strong>{d.name}</strong>
          {!slots.length && <p className="text-muted-foreground">Свободно весь день</p>}
          {slots.map(b => <p key={b.id}>{clock(b.startMin)}–{clock(b.endMin)} · {people.find(p=>p.id===b.employeeId)?.name ?? "Занято"}</p>)}
        </li>;
      })}
    </ul>
  </details>;
}
