import {db} from "@/db/client";
import {activityTypes} from "@/db/schema";
import {standardActivities,type Activity} from "@/domain/activity-policy";

export async function catalog():Promise<Activity[]>{
 const rows=await db.select().from(activityTypes);
 const items=new Map(standardActivities().map(a=>[a.id,a]));
 for(const r of rows)items.set(r.id,{...r.definition,id:r.id});
 return [...items.values()];
}
