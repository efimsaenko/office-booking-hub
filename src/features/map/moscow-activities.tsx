import { and, eq, gt } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db/client";
import { activitySignups, departments, employees } from "@/db/schema";
import { OFFICE_MANAGER_BY_OFFICE } from "@/db/seed-data/services";
import {catalog} from "@/server/activity-catalog";
import {sessions,visible} from "@/domain/activity-policy";
import { addDaysKey,atLocal,todayKey,weekdayOf,formatDayLong, formatTime } from "@/domain/time";
import { ActivitySignup } from "./activity-signup";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export async function OfficeActivities({ employeeId, now, officeId }: { employeeId: string; now: number; officeId:string }) {
  const spb = officeId === "spb";
  const [signups, [contacts], totals] = await Promise.all([
    db.select().from(activitySignups).where(and(eq(activitySignups.employeeId, employeeId), gt(activitySignups.startAt, now))),
    db.select({ id: employees.id, name: employees.fullName, channel: departments.chat })
      .from(employees).innerJoin(departments, eq(departments.id, employees.departmentId))
      .where(eq(employees.id, OFFICE_MANAGER_BY_OFFICE[spb ? "spb" : "msk"])),
    db.select({id:activitySignups.activityId,start:activitySignups.startAt}).from(activitySignups).where(gt(activitySignups.startAt,now)),
  ]);
  const weekEnd=atLocal(addDaysKey(todayKey(now),8-weekdayOf(todayKey(now))),0);
  const activities = (await catalog()).filter(a=>a.office===officeId && visible(a,now)).map(a=>({...a,sessions:sessions(a,now).map(start=>({start,available:start>now,label:a.repeat==="once"?"Разовое занятие":start<weekEnd?"Эта неделя":"Следующая неделя"}))}));
  return (
    <section id={spb ? "spb-activities" : "moscow-activities"} aria-labelledby={officeId+"-activities-title"}
      className="scroll-mt-24 rounded-[1.75rem] border bg-card p-5 sm:p-6">
      <h2 id={officeId+"-activities-title"} className="text-2xl font-bold">Активности в {spb ? "Санкт-Петербурге" : "Москве"}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Выберите занятие и неделю. <Link className="font-semibold text-brand-text underline" href="/my#activities">Мои записи</Link>
      </p>
      <p className="mt-1 text-sm text-muted-foreground">Местное время офиса · учебное расписание.</p>
      <ul className={spb ? "mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" : "mt-5 grid gap-3 md:grid-cols-3"}>
        {activities.map((activity) => {
          const registrations = new Set(signups.filter((row) => row.activityId === activity.id).map((row) => row.startAt));
          const joined = activity.sessions.filter((slot) => registrations.has(slot.start)).length;
          return (
            <li key={activity.id} className="flex flex-col gap-3 rounded-2xl border bg-surface/40 p-4">
              <h3 className="text-lg font-bold">{activity.title}</h3>
              <p className="text-xs font-semibold text-brand-text">{activity.level}</p>
              <p className="text-sm">{activity.description}</p>
              <p className="text-sm font-semibold text-brand-text">{activity.sessions.length ? formatDayLong((activity.sessions.find(s=>s.available)??activity.sessions[0]).start)+" · "+activity.time : "Нет занятий на ближайшие две недели"}</p>
              <div className="mt-auto space-y-2 pt-1">
                {joined > 0 && <p className="text-sm font-medium text-brand-text">Ваших записей: {joined}</p>}
                <Dialog>
                  <DialogTrigger asChild>
                    <Button variant="outline" aria-label={`Подробнее: ${activity.title}`}>Подробнее</Button>
                  </DialogTrigger>
                  <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
                    <DialogHeader className="pr-8">
                      <DialogTitle className="text-xl">{activity.title}</DialogTitle>
                      <DialogDescription>{activity.description}</DialogDescription>
                    </DialogHeader>
                    <dl className="grid gap-3 rounded-xl bg-surface p-3 sm:grid-cols-2">
                      <div><dt className="font-semibold">Периодичность</dt><dd>{activity.repeat==="weekly"?"Раз в неделю":"Разовое событие"} · {activity.location}</dd></div>
                      <div><dt className="font-semibold">Ведущий</dt><dd>{activity.host}</dd></div>
                      <div><dt className="font-semibold">Уровень</dt><dd>{activity.level}</dd></div><div><dt className="font-semibold">Координатор</dt><dd>{activity.coordinator}</dd></div>
                      <div><dt className="font-semibold">Ответственный в Хабе</dt><dd>{contacts ? <Link className="underline underline-offset-2" href={`/people/${contacts.id}`}>{contacts.name}</Link> : spb ? "Офис-менеджер Петербурга" : "Офис-менеджер Москвы"}</dd></div>
                      <div><dt className="font-semibold">Канал для вопросов</dt><dd>{contacts?.channel || "Уточняется у офис-менеджера"}</dd></div>
                      <div className="sm:col-span-2"><dt className="font-semibold">Что взять</dt><dd>{activity.equipment}</dd></div>
                    </dl>
                    <ul aria-label="Выбор недели" className="grid gap-2 sm:grid-cols-2">
                      {activity.sessions.map((slot) => (
                        <li key={slot.start} className="space-y-2 rounded-xl border p-3">
                          <h4 className="font-bold">{slot.label}</h4>
                          <p>{formatDayLong(slot.start)} · {formatTime(slot.start)}</p>
                          {slot.available ? <ActivitySignup now={now} contact={activity.coordinator+" · "+(contacts?.channel??"офис-менеджер")} capacity={activity.capacity} total={totals.filter(r=>r.id===activity.id&&r.start===slot.start).length} opens={slot.start-activity.hours*3600000} id={activity.id} start={slot.start} joined={registrations.has(slot.start)} />
                            : <p className="text-muted-foreground">Занятие уже прошло.</p>}
                        </li>
                      ))}
                    </ul>
                  </DialogContent>
                </Dialog>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
