import {resourceTemplates} from "@/domain/activity-policy";
import {getOfficeData} from "@/server/queries/office";
import {requestTime} from "@/server/request-time";
import {eq,desc} from "drizzle-orm";
import {db} from "@/db/client";
import {activitySignups as seats,employees} from "@/db/schema";
import {catalog} from "@/server/activity-catalog";
import {isAdmin,requireUser} from "@/server/session";
import {OfficeActivities} from "@/features/map/moscow-activities";
import {ActivityForm,SeatForm} from "@/features/map/activity-admin";
import {todayKey,formatDayShort,formatTime,addDaysKey} from "@/domain/time";
import {PageHeader} from "@/features/shell/panel";

export default async function Activities(){
 const user=await requireUser(),now=requestTime(),today=todayKey(now);
 const admin=isAdmin(user);
 const items=admin?await catalog():[];
 const office=admin?await getOfficeData():null;
 const registry=[
   ...items.map(a=>({id:a.id,kind:a.repeat,office:a.office,title:a.title,capacity:a.capacity,detail:a.location+" · "+a.time+" · "+a.host})),
   ...(office?.rooms??[]).map(r=>({id:r.id,kind:"room" as const,office:r.officeId,title:r.name,capacity:r.capacity,detail:r.floorLevel+" этаж · "+(r.isActive?"По интервалам":"Закрыта")}))
 ];
 const rows=admin?await db.select({name:employees.fullName,subject:seats.employeeId,activity:seats.activityId,start:seats.startAt,attended:seats.attended}).from(seats).innerJoin(employees,eq(seats.employeeId,employees.id)).orderBy(desc(seats.startAt)):[];
 return <main className="mx-auto max-w-6xl space-y-5">
 <PageHeader title="Все активности" description="Занятия и клубы двух офисов. В карточке — уровень подготовки, экипировка и расписание."/>
 <nav className="flex flex-wrap gap-3 text-sm font-semibold text-brand-text"><a href="#spb-activities">Санкт-Петербург</a><a href="#moscow-activities">Москва</a><a href="/my#activities">Мои записи</a>{admin&&<a href="#manage">Управление</a>}</nav>
 {admin&&<details className="rounded-2xl border bg-card p-5"><summary className="cursor-pointer font-semibold">Реестр ресурсов · {registry.length}</summary>
 {Object.entries(resourceTemplates).map(([key,template])=><section className="mt-4" key={key}><h2 className="font-bold">{template.label}</h2>
 {registry.filter(r=>r.kind===key).map(r=><div key={r.id} className="grid gap-1 border-b py-2 text-sm sm:grid-cols-3">
 <strong>{r.title}</strong><span>{r.office==="spb"?"Санкт-Петербург":"Москва"} · {r.capacity} мест</span><span>{r.detail}</span></div>)}</section>)}</details>}
 {admin&&<ActivityForm items={items} today={today}/>}
 {["spb","msk"].map(office=><OfficeActivities key={office} officeId={office} employeeId={user.id} now={now}/>)}
 {admin&&<section id="manage" className="scroll-mt-24 space-y-4 rounded-3xl border bg-card p-5"><h2 className="text-xl font-bold">Участники и посещения</h2>
 <form action="/api/admin/export" className="flex flex-wrap items-center gap-3 text-sm">
 <label>С <input type="date" name="from" required defaultValue={addDaysKey(today,-30)}/></label><label>По <input type="date" name="to" required defaultValue={addDaysKey(today,30)}/></label>
 <select name="kind" aria-label="Состав выгрузки"><option value="activities">Записи и посещения</option><option value="rooms">Переговорки</option></select><button className="rounded-lg border px-3 py-2 font-semibold">Скачать CSV</button></form>
 {!rows.length&&<p>Пока нет записей</p>}
 {rows.map(r=><article key={r.activity+r.start+r.subject} className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
 <div><strong>{r.name} · {items.find(a=>a.id===r.activity)?.title}</strong><p>{formatDayShort(r.start)} · {formatTime(r.start)} · {r.attended===null?"Записан":r.attended?"Был":"Не был"}</p></div>
 <SeatForm {...r} past={r.start<=now}/></article>)}</section>}
 </main>
}
