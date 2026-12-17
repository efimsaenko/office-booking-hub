"use client";
import {useActionState,useEffect,useState} from "react";
import {Button} from "@/components/ui/button";
import {setActivitySignup} from "@/server/actions/activity-actions";
import {formatDayShort,formatTime,HOUR} from "@/domain/time";

type Totals={counts:Record<string,number>;mine:string[]};
let timer:ReturnType<typeof setInterval>|undefined;
const listeners=new Set<(data:Totals|null)=>void>();
let fetching=false;
async function refresh(){
 if(document.hidden||fetching)return;
 fetching=true;
 try{
  const res=await fetch("/api/activities",{cache:"no-store",signal:AbortSignal.timeout(6000)});
  if(!res.ok)throw Error();
  const data=await res.json();
  listeners.forEach(fn=>fn(data));
 }catch{listeners.forEach(fn=>fn(null))}finally{fetching=false}
}
export function ActivitySignup({id,start,joined,capacity,total=0,opens=0,contact,now}:{id:string;start:number;joined:boolean;capacity?:number;total?:number;opens?:number;contact?:string;now:number}){
 const [snapshot,setSnapshot]=useState<{data:Totals|null;time:number}>();
 useEffect(()=>{
  const fn=(data:Totals|null)=>setSnapshot({data,time:Date.now()});
  listeners.add(fn);
  if(!timer){timer=setInterval(refresh,1000);window.addEventListener("online",refresh);void refresh()}
  return ()=>{listeners.delete(fn);if(!listeners.size){clearInterval(timer);timer=undefined;window.removeEventListener("online",refresh)}};
 },[]);
 const key=id+":"+start;
 const current=capacity ? snapshot?.data?.mine.includes(key)??joined : joined;
 const [message,submit,pending]=useActionState(async()=>{
  try{return await setActivitySignup(id,start,!current)}
  catch{return "Связь прервалась. Проверьте «Мои активности» перед повтором."}
  finally{void refresh()}
 },"");
 const time=snapshot?.time??now;
 const taken=snapshot?.data?snapshot.data.counts[key]??0:total;
 const reason=time>=start?"Занятие началось":current?(start-time<=6*HOUR?"До начала 6 часов или меньше. Отмена через координатора · "+contact:""):time<opens?"Открытие "+formatDayShort(opens)+" · "+formatTime(opens):capacity && taken>=capacity?"Мест нет":"";
 return <form action={submit} className="space-y-2">
 {current && capacity && <p className="font-semibold text-brand-text">Вы записаны</p>}
 {capacity && <p className="text-sm font-medium">Свободно {Math.max(0,capacity-taken)} из {capacity}</p>}
 <Button size="sm" variant={current?"outline":"default"} disabled={pending||!!reason||snapshot?.data===null}>{pending?"Сохраняем…":current?"Отменить запись":"Записаться"}</Button>
 {reason&&<p className="text-sm">{reason}</p>}
 {snapshot?.data===null&&<p role="alert">Нет связи. Проверяем доступность…</p>}
 {message&&<p role="status" className="text-sm">{message}</p>}
 </form>
}
