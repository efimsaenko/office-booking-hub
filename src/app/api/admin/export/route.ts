import { permissions } from "@/domain/access";
import { catalog } from "@/server/activity-catalog";
import { activitySignups,employees } from "@/db/schema";
import { isDateKey } from "@/domain/time";
import { eq, and, asc, gte, inArray, lt } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { bookingParticipants, bookings } from "@/db/schema";
import { meetingType } from "@/domain/catalog";
import { addDaysKey, atLocal, formatTime, localDateKey, todayKey } from "@/domain/time";
import { getOfficeData } from "@/server/queries/office";
import { getCurrentUser } from "@/server/session";

import { bookingReport } from "@/domain/booking-report";

export const dynamic = "force-dynamic";

function csvCell(value: string | number): string {
  const text = String(value);
  // Защита от CSV-инъекций в Excel: формулы не исполняем
  const safe = /^\s*[=+\-@]/.test(text) ? `'${text}` : text;
  return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** CSV действующих переговорок за период. Посещения доступны только офис-менеджеру. */
export async function GET(request:Request) {
  const user = await getCurrentUser();
  if (!user || !permissions(user).roomReport) return NextResponse.json({ error: "Нет доступа" }, { status: 403 });
  const today = todayKey(Date.now());
  const params=new URL(request.url).searchParams;
  const from=params.get("from")??addDaysKey(today,-30),to=params.get("to")??today;
  if(!isDateKey(from)||!isDateKey(to)||from>to||to>addDaysKey(from,366))return new Response("Проверьте даты, максимум год",{status:400});
  const begin=atLocal(from,0),end=atLocal(addDaysKey(to,1),0);
  if(params.get("kind")==="activities"){
    if(!permissions(user).attendance)return new Response("Нет доступа",{status:403});
    const items=await catalog();
    const rows=await db.select({name:employees.fullName,id:activitySignups.activityId,start:activitySignups.startAt,attended:activitySignups.attended})
      .from(activitySignups).innerJoin(employees,eq(employees.id,activitySignups.employeeId)).where(and(gte(activitySignups.startAt,begin),lt(activitySignups.startAt,end))).orderBy(asc(activitySignups.startAt));
    const data=rows.map(r=>{
      const a=items.find(i=>i.id===r.id);
      return [localDateKey(r.start),formatTime(r.start),a?.office??"",a?.title??r.id,r.name,"Да",r.attended===null?"Не отмечено":r.attended?"Да":"Нет"].map(csvCell).join(";");
    });
    return new Response("\uFEFF"+["Дата;Время;Офис;Активность;Сотрудник;Запись;Посещение",...data].join("\r\n"),{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":"attachment; filename=activities-"+from+"-"+to+".csv","Cache-Control":"no-store"}});
  }
  const office = await getOfficeData();
  const city = params.get("office");
  const activeIds=office.rooms.filter(r=>r.isActive && (!city || r.officeId === city)).map(r=>r.id);
  const rows = await db
    .select()
    .from(bookings)
    .where(and(inArray(bookings.roomId,activeIds),gte(bookings.startAt, begin), lt(bookings.startAt,end)))
    .orderBy(asc(bookings.startAt));
  const ids = rows.map((r) => r.id);
  const participants = ids.length
    ? await db.select().from(bookingParticipants).where(inArray(bookingParticipants.bookingId, ids))
    : [];
  const countBy = new Map<string, number>();
  for (const p of participants) countBy.set(p.bookingId, (countBy.get(p.bookingId) ?? 0) + 1);
  const room = new Map(office.rooms.map((r) => [r.id, r.name]));
  const person = new Map(office.people.map((p) => [p.id, p.fullName]));
  const dept = new Map(office.departments.map((d) => [d.id, d.shortName]));

  const header = ["Дата", "Начало", "Конец", "Переговорка", "Встреча", "Тип", "Отдел", "Организатор", "В списке", "Статус брони", "Подтверждение на месте"];
  const lines = rows.map((b) =>
    [
      localDateKey(b.startAt),
      formatTime(b.startAt),
      formatTime(b.endAt),
      b.roomId ? (room.get(b.roomId) ?? b.roomId) : "—",
      b.title,
      meetingType(b.typeId).label,
      b.departmentId ? (dept.get(b.departmentId) ?? "") : "",
      person.get(b.organizerId) ?? "",
      countBy.get(b.id) ?? 1,
      ...bookingReport(b),
    ]
      .map(csvCell)
      .join(";"),
  );
  const body = `﻿${[header.join(";"), ...lines].join("\r\n")}`;
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="office-hub-bookings-${today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
