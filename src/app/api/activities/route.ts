import {db} from "@/db/client";
import {activitySignups as seats} from "@/db/schema";
import {getCurrentUser} from "@/server/session";
import {and,count,eq,gt} from "drizzle-orm";
export async function GET(){
 const user=await getCurrentUser();
 if(!user)return new Response(null,{status:401});
 const rows=await db.select({id:seats.activityId,start:seats.startAt,n:count()}).from(seats).where(gt(seats.startAt,Date.now())).groupBy(seats.activityId,seats.startAt);
 const mine=await db.select({id:seats.activityId,start:seats.startAt}).from(seats).where(and(gt(seats.startAt,Date.now()),eq(seats.employeeId,user.id)));
 return Response.json({counts:Object.fromEntries(rows.map(r=>[r.id+":"+r.start,r.n])),mine:mine.map(r=>r.id+":"+r.start)},{headers:{"Cache-Control":"no-store"}});
}
