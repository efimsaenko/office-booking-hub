import { and, count, eq, gte, inArray, isNotNull, lt } from "drizzle-orm";
import { db } from "@/db/client";
import { activitySignups as seats, bookings, meetingFeedback } from "@/db/schema";
import { addDaysKey, atLocal } from "@/domain/time";
import { catalog } from "@/server/activity-catalog";

export async function Evidence({roomIds, officeId, from, to}: {
  roomIds:string[]; officeId:string; from:string; to:string;
}) {
  const start = atLocal(from,0), end = atLocal(addDaysKey(to,1),0);
  const activities = (await catalog()).filter(a=>a.office===officeId).map(a=>a.id);
  const scope = and(inArray(bookings.roomId,roomIds),gte(bookings.startAt,start),lt(bookings.startAt,end));
  const [[checkins],[feedback],groups] = await Promise.all([
    db.select({n:count()}).from(bookings).where(and(scope,isNotNull(bookings.checkedInAt))),
    db.select({n:count()}).from(meetingFeedback).innerJoin(bookings,eq(meetingFeedback.bookingId,bookings.id)).where(scope),
    db.select({attended:seats.attended,n:count()}).from(seats)
      .where(and(inArray(seats.activityId,activities),gte(seats.startAt,start),lt(seats.startAt,end))).groupBy(seats.attended)
  ]);
  const n = (value:boolean|null) => groups.find(g=>g.attended===value)?.n ?? 0;
  return <section className="rounded-3xl border bg-card p-5">
    <h2 className="text-xl font-bold">Отметки и обратная связь</h2>
    <p className="text-sm text-muted-foreground">Выбранный офис · по дате начала с {from} по {to} включительно</p>
    <dl className="mt-4 grid gap-3 sm:grid-cols-3">
      <div><dt>Брони с отметкой у комнаты</dt><dd className="text-2xl font-bold">{checkins.n}</dd><dd className="text-sm">Одна отметка на бронь</dd></div>
      <div><dt>Ответы об этих встречах</dt><dd className="text-2xl font-bold">{feedback.n}</dd><dd className="text-sm">Каждый ответ считается отдельно</dd></div>
      <div><dt>Посещения занятий</dt><dd className="text-2xl font-bold">{n(true)} из {n(true)+n(false)+n(null)}</dd><dd className="text-sm">Не пришли {n(false)} · без отметки {n(null)}</dd></div>
    </dl>
  </section>;
}
