import {z} from "zod";
import {allActivities,capacityFor} from "./office-activities";
import {atLocal,addDaysKey,todayKey,weekdayOf,HOUR,isDateKey} from "./time";

const short=z.string().trim().min(1).max(100);
export const definition=z.object({
 title:short,office:z.enum(["spb","msk"]),host:short,location:short,coordinator:short,
 description:z.string().trim().min(1).max(800),level:short,equipment:z.string().trim().min(1).max(300),
 capacity:z.coerce.number().int().min(6).max(20),hours:z.coerce.number().int().min(1).max(8760),
 date:z.string().refine(isDateKey),time:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
 repeat:z.enum(["once","weekly"]),visibleFrom:z.string().refine(isDateKey),visibleTo:z.string().refine(isDateKey)
}).refine(a=>a.visibleFrom<=a.visibleTo && (a.repeat==="weekly"||a.visibleFrom<=a.date) && a.visibleTo>=a.date);
export type ActivityDefinition=z.infer<typeof definition>;
export type Activity=ActivityDefinition & {id:string};
export const resourceTemplates={
 room:{label:"Переговорка",fields:["office","name","capacity","equipment","interval"]},
 once:{label:"Разовая активность",fields:Object.keys(definition.shape)},
 weekly:{label:"Еженедельное занятие",fields:Object.keys(definition.shape)}
};
export function standardActivities():Activity[]{
 return allActivities.map(a=>{
 const spb=a.id.startsWith("spb-");
 const sport=a.id.replace("spb-","");
 const details:Record<string,[string,string,string]>={
 boxing:["Инструктор 96","Начальный · работа в парах по желанию","Тренер покажет базовые движения. На первом занятии можно наблюдать и выбрать комфортный темп."],
 yoga:["Инструктор 64","С нуля · гибкость не требуется","На занятии чередуем дыхательные упражнения, мягкую растяжку и отдых. Есть облегчённые варианты."],
 "roller-club":["Инструктор 36","Начальный · можно без опыта","Сначала знакомимся с площадкой и учимся держать равновесие. Для проката заранее сообщите размер."],
 karting:["Инструктор 94","Для новичков и опытных","Инструктаж, знакомство с трассой, отдельные группы по опыту. Приходите за 15 минут до старта."],
 english:["Инструктор 49","A2–B1","Разговорная практика в небольших группах. Подготовьте короткий рассказ о своей работе."]};
 const [host,level,extra]=details[sport];
 return {...a,host,level,description:a.description+" "+extra,office:spb?"spb":"msk",coordinator:spb?"Участник 14":"Участник 25",
 capacity:capacityFor(a.id),hours:336,repeat:"weekly",date:addDaysKey("2020-01-06",a.weekday-1),time:Math.floor(a.minutes/60)+":"+String(a.minutes%60).padStart(2,"0"),visibleFrom:"2020-01-01",visibleTo:"2099-12-31"};
 });
}
export function visible(a:Activity,now:number){const day=todayKey(now);return day>=a.visibleFrom && day<=a.visibleTo}
export function sessions(a:Activity,now:number){
 const [h,m]=a.time.split(":").map(Number);
 const day=todayKey(now);
 const first=addDaysKey(day,weekdayOf(a.date)-weekdayOf(day));
 const dates=a.repeat==="once"?[a.date]:[first,addDaysKey(first,7)].filter(d=>d>=a.date && d<=a.visibleTo);
 return dates.map(d=>atLocal(d,h*60+m));
}
export function denyActivity(a:Activity,start:number,now:number,join:boolean){
 if(!join && start-now<=6*HOUR)return "До начала осталось 6 часов или меньше. Обратитесь к координатору: "+a.coordinator;
 if(join && (!visible(a,now)||!sessions(a,now).includes(start)||start<=now))return "Занятие недоступно. Проверьте расписание.";
 if(join && now<start-a.hours*HOUR)return "Запись ещё не открыта";
 return "";
}
