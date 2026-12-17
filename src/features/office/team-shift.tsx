"use client";
import {startTransition,useActionState} from "react";
import {bookDeskAction} from "@/server/actions/desk-actions";
import {Button} from "@/components/ui/button";

type Option={id:string;name:string};
export function TeamShift({people,desks,date}:{people:Option[];desks:Option[];date:string}){
 const [result,submit,busy]=useActionState(async(_:string,data:FormData)=>{
   const minute=(key:string)=>{const [h,m]=String(data.get(key)).split(":").map(Number);return h*60+m};
   const res=await bookDeskAction({...Object.fromEntries(data),startMin:minute("from"),endMin:minute("to")});
   return res.ok ? res.message ?? "Назначено" : res.error;
 },"");
 if(!people.length)return null;
 return <details className="rounded-2xl border bg-card p-4"><summary className="cursor-pointer font-semibold">Назначить смену команде</summary>
 <form onSubmit={event=>{event.preventDefault();const data=new FormData(event.currentTarget);startTransition(()=>submit(data))}} className="mt-4 grid gap-3 sm:grid-cols-3 [&_input]:rounded-lg [&_select]:rounded-lg [&_input]:border [&_select]:border [&_input]:p-2 [&_select]:p-2">
 {([["employeeId","Сотрудник",people],["deskId","Место",desks]] as const).map(([key,title,items])=><label key={key} className="grid gap-1">{title}<select required name={key}>{items.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>)}
 <label className="grid gap-1">День смены<input name="dateKey" type="date" defaultValue={date} required/></label>
 <label className="grid gap-1">С<input name="from" type="time" step="900" defaultValue="09:00" required/></label>
 <label className="grid gap-1">До<input name="to" type="time" step="900" defaultValue="18:00" required/></label>
 <Button disabled={busy||!desks.length} className="self-end">Назначить смену</Button></form><p role="status">{result}</p></details>
}
