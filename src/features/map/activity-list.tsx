import { asc, eq, inArray, count, gt } from "drizzle-orm";
import { db } from "@/db/client";
import { activitySignups as signups, employees } from "@/db/schema";
import {catalog} from "@/server/activity-catalog";
import {sessions} from "@/domain/activity-policy";
import { formatDayShort, formatTime } from "@/domain/time";
import { ActivitySignup } from "./activity-signup";
import Link from "next/link";

export async function ActivityList({userId, office, now}: {userId?:string; office?:string; now:number}) {
  const allActivities=await catalog();
  const slots = allActivities.filter(a=>a.office===office).flatMap(a=>sessions(a,now).map(start=>({...a,start})));
  const rows = await db.select({id:signups.activityId,start:signups.startAt,name:employees.fullName})
    .from(signups).innerJoin(employees,eq(employees.id,signups.employeeId))
    .where(userId ? eq(signups.employeeId,userId) : inArray(signups.startAt,slots.map(slot=>slot.start)))
    .orderBy(asc(signups.startAt),asc(employees.fullName));
  const counts = userId ? await db.select({ id: signups.activityId, start: signups.startAt, n: count() })
    .from(signups).where(gt(signups.startAt, now)).groupBy(signups.activityId, signups.startAt) : [];
  const taken = new Map(counts.map(r => [r.id + ":" + r.start, r.n]));
  const when = (start:number)=>formatDayShort(start)+" · "+formatTime(start);
  return <section id="activities" className="scroll-mt-24 rounded-3xl border bg-card p-5">
    <h2 className="text-xl font-bold">{userId ? "Мои активности" : "Активности · участники на две недели"}</h2>
    {userId ? <>
      <Link href="/activities" className="text-sm font-semibold text-brand-text underline">Выбрать занятие</Link>
      {!rows.length && <p className="mt-3 text-sm text-muted-foreground">Записей пока нет</p>}
      {[...rows.filter(r=>r.start>now),...rows.filter(r=>r.start<=now).reverse()].map(({id,start})=>{
        const item=allActivities.find(a=>a.id===id);
        return <div key={id+start} className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
          <div><strong>{item?.title ?? id} · {when(start)}</strong><p className="text-sm text-muted-foreground">{!item ? "Город не указан" : item.office==="spb"?"Санкт-Петербург":"Москва"} · {item?.location}</p></div>
          {start>now ? <ActivitySignup now={now} contact={item?.coordinator??"Офис-менеджер"} id={id} start={start} joined capacity={item?.capacity} total={taken.get(id+":"+start)} /> : <span className="text-sm text-muted-foreground">В истории</span>}
        </div>;
      })}
    </> : <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {slots.sort((a,b)=>a.start-b.start).map(slot=>{
        const names=rows.filter(r=>r.start===slot.start && r.id===slot.id).map(r=>r.name);
        return <details key={slot.id+slot.start} className="rounded-xl bg-muted/50 p-3 text-sm">
          <summary className="cursor-pointer"><strong>{slot.title} · {names.length} из {slot.capacity}</strong><p>{when(slot.start)}</p></summary>
          <p className="mt-2 text-muted-foreground">{names.join(", ") || "Записей нет"}</p>
        </details>;
      })}
    </div>}
  </section>;
}
