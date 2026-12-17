"use client";
import {useActionState,useState,startTransition} from "react";
import {manageSeat,saveActivity} from "@/server/actions/activity-actions";
import {resourceTemplates,type Activity} from "@/domain/activity-policy";
import {Button} from "@/components/ui/button";

export function ActivityForm({items,today}:{items:Activity[];today:string}){
 const [id,select]=useState("");
 const a=items.find(r=>r.id===id);
 return <Editor id={id} a={a} items={items} today={today} select={select}/>;
}
function Editor({id,a,items,today,select}:{id:string;a?:Activity;items:Activity[];today:string;select:(id:string)=>void}){
 const [message,submit,pending]=useActionState(saveActivity,"");
 return <details className="rounded-2xl border bg-card p-5"><summary className="cursor-pointer text-lg font-bold">Создать или изменить активность</summary>
 <label className="mt-4 grid gap-1 text-sm">Шаблон<select className="rounded-xl border p-3" value={id} onChange={e=>select(e.target.value)}>
 <option value="">Новая активность</option>{items.map(i=><option key={i.id} value={i.id}>{i.title} · {i.office.toUpperCase()}</option>)}</select></label>
 <form key={id} onSubmit={event=>{event.preventDefault();const data=new FormData(event.currentTarget);startTransition(()=>submit(data))}} className="mt-4 grid gap-4 text-sm sm:grid-cols-3 [&_input]:min-w-0 [&_input]:rounded-xl [&_input]:border [&_input]:p-3 [&_select]:rounded-xl [&_select]:border [&_select]:p-3">
 <input type="hidden" name="id" value={id}/>
 <label className="grid gap-1">Формат<select name="repeat" defaultValue={a?.repeat??"once"}>{(["once","weekly"] as const).map(k=><option key={k} value={k}>{resourceTemplates[k].label}</option>)}</select></label>
 <label className="grid gap-1">Офис<select name="office" defaultValue={a?.office??"spb"}><option value="spb">Санкт-Петербург</option><option value="msk">Москва</option></select></label>
 {([["title","Название"],["host","Тренер или ведущий"],["coordinator","Координатор и контакт"],["location","Локация"],["level","Начальный уровень"],["equipment","Что взять"],["description","Описание занятия"]] as const).map(([field,label])=><label key={field} className={field==="description"?"grid gap-1 sm:col-span-3":"grid gap-1"}>{label}<input name={field} defaultValue={a?.[field]} required/></label>)}
 <label className="grid gap-1">Первая дата<input type="date" name="date" required defaultValue={a?.date??today}/></label>
 <label className="grid gap-1">Начало<input type="time" name="time" required defaultValue={a?.time??"18:00"}/></label>
 <label className="grid gap-1">Вместимость<input type="number" min={6} max={20} name="capacity" required defaultValue={a?.capacity??12}/></label>
 <label className="grid gap-1">За сколько часов открыть запись<input type="number" name="hours" min={1} max={8760} defaultValue={a?.hours??168} required/></label>
 <label className="grid gap-1">Показывать с<input type="date" name="visibleFrom" defaultValue={a?.visibleFrom??today} required/></label>
 <label className="grid gap-1">Показывать по<input type="date" name="visibleTo" defaultValue={a?.visibleTo} required/></label>
 <Button disabled={pending}>Сохранить активность</Button><p role="status" className="sm:col-span-2">{message}</p>
 </form></details>
}

export function SeatForm({activity,subject,start,past}:{activity:string;subject:string;start:number;past:boolean}){
 const [result,submit,busy]=useActionState(manageSeat,"");
 return <form action={submit} className="flex flex-wrap items-center gap-2">
 <input type="hidden" name="subject" value={subject}/><input type="hidden" name="activity" value={activity}/><input type="hidden" name="start" value={start}/>
 {past?<><Button size="sm" name="action" value="present" disabled={busy}>Пришёл</Button><Button size="sm" variant="outline" name="action" value="absent" disabled={busy}>Не пришёл</Button></>:<><input name="reason" placeholder="Причина снятия" aria-label="Причина снятия" required maxLength={300} className="min-w-0 rounded-lg border p-2"/><Button size="sm" variant="outline" name="action" value="remove" disabled={busy}>Снять запись</Button></>}
 <span role="status" className="text-sm">{result}</span></form>
}
