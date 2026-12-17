"use server";
import {and,eq,gt,count} from "drizzle-orm";
import {revalidatePath} from "next/cache";
import {db} from "@/db/client";
import {activitySignups as seats,activityTypes,activityLog} from "@/db/schema";
import {definition,denyActivity} from "@/domain/activity-policy";
import {formatDayShort,formatTime,atLocal} from "@/domain/time";
import {catalog} from "../activity-catalog";
import {notify} from "../booking-service";
import {requireUser,isAdmin} from "../session";

export async function setActivitySignup(activityId:string,startAt:number,join:boolean){
 const user=await requireUser();
 if(typeof activityId!=="string"||!Number.isSafeInteger(startAt)||typeof join!=="boolean")return "Проверьте данные";
 const a=(await catalog()).find(r=>r.id===activityId);
 if(!a)return "Занятие недоступно";
 try{
 const result=await db.transaction(async tx=>{
  const now=Date.now();
  const [recent]=await tx.select({n:count()}).from(activityLog).where(and(eq(activityLog.actor,user.id),gt(activityLog.created,now-60000)));
  if(recent.n>=8)return "Слишком много действий. Повторите через минуту.";
  await tx.insert(activityLog).values({id:crypto.randomUUID(),actor:user.id,subject:user.id,activity:activityId,start:startAt,created:now,action:join?"join":"cancel"});
  const error=denyActivity(a,startAt,now,join);
  if(error)return error;
  const slot=and(eq(seats.activityId,activityId),eq(seats.startAt,startAt));
  const own=and(slot,eq(seats.employeeId,user.id));
  if(join){
   const [existing]=await tx.select().from(seats).where(own);
   if(existing)return "Вы уже записаны.";
   const [total]=await tx.select({n:count()}).from(seats).where(slot);
   if(total.n>=a.capacity)return "Свободных мест больше нет.";
   await tx.insert(seats).values({activityId,startAt,employeeId:user.id});
  }else if(!(await tx.delete(seats).where(own).returning()).length)return "Запись уже отменена.";
  const title=join?"Запись подтверждена":"Запись отменена";
  await notify(tx,[user.id],{kind:"info",title:title+" · "+a.title,body:formatDayShort(startAt)+" · "+formatTime(startAt)+" · "+a.location,href:"/my#activities"},now);
  return title+".";
 });
 revalidatePath("/","layout");
 return result;
 }catch(error){
  console.error("activity-write",error instanceof Error?error.name:"unknown");
  return "Не удалось подтвердить результат. Проверьте «Мои активности» и повторите позже.";
 }
}

export async function saveActivity(_:string,data:FormData){
 const user=await requireUser();
 if(!isAdmin(user))return "Недостаточно прав";
 const parsed=definition.safeParse(Object.fromEntries(data));
 if(!parsed.success)return "Проверьте поля и даты. Первая дата занятия должна входить в период видимости.";
 const a=parsed.data;
 const requested=String(data.get("id")??"");
 const id=requested||crypto.randomUUID();
 const current=(await catalog()).find(r=>r.id===id);
 if(requested&&!current)return "Шаблон не найден";
 const [h,m]=a.time.split(":").map(Number);
 if(!current && atLocal(a.date,h*60+m)<=Date.now())return "Укажите будущую дату начала";
 if(current && (a.date!==current.date||a.time!==current.time||a.repeat!==current.repeat||a.office!==current.office))return "Для нового расписания создайте отдельное занятие";
 const result=await db.transaction(async tx=>{
  const rows=await tx.select().from(seats).where(and(eq(seats.activityId,id),gt(seats.startAt,Date.now())));
  const totals=new Map<number,number>();
  for(const row of rows){
   const n=(totals.get(row.startAt)??0)+1;
   if(n>a.capacity||row.startAt>atLocal(a.visibleTo,1439)||row.startAt<atLocal(a.visibleFrom,0))return "Изменение затронет действующие записи";
   totals.set(row.startAt,n);
  }
  const all=await tx.select().from(activityTypes);
  if(all.some(x=>x.id!==id && x.definition.title===a.title && x.definition.office===a.office && x.definition.date===a.date && x.definition.time===a.time))return "Такое занятие уже создано";
  await tx.insert(activityTypes).values({id,definition:a}).onConflictDoUpdate({target:activityTypes.id,set:{definition:a}});
  return "Сохранено · "+a.title;
 });
 revalidatePath("/","layout");
 return result;
}

export async function manageSeat(_:string,data:FormData){
 const user=await requireUser();
 if(!isAdmin(user))return "Нет доступа";
 const activity=String(data.get("activity")),subject=String(data.get("subject")),start=Number(data.get("start"));
 const action=String(data.get("action")),reason=String(data.get("reason")??"").trim();
 const a=(await catalog()).find(x=>x.id===activity);
 if(!a||!Number.isSafeInteger(start)||!["remove","present","absent"].includes(action))return "Проверьте запись";
 if(action==="remove"&&(!reason||reason.length>300))return "Укажите причину снятия";
 if((action==="remove")!==(start>Date.now()))return "Обновите список. Время занятия изменилось";
 const result=await db.transaction(async tx=>{
  const where=and(eq(seats.activityId,activity),eq(seats.startAt,start),eq(seats.employeeId,subject));
  const changed=action==="remove"?await tx.delete(seats).where(where).returning():await tx.update(seats).set({attended:action==="present"}).where(where).returning();
  if(!changed.length)return "Запись уже снята";
  await tx.insert(activityLog).values({id:crypto.randomUUID(),actor:user.id,subject,activity,start,action,reason,created:Date.now()});
  if(action==="remove")await notify(tx,[subject],{kind:"info",title:"Координатор снял запись · "+a.title,body:formatDayShort(start)+" · "+formatTime(start)+" · "+reason,href:"/activities"});
  return action==="remove"?"Место освобождено":"Отметка сохранена";
 });
 revalidatePath("/","layout");
 return result;
}
