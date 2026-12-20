import { demoTarget } from "./demo-target";
import {sql} from "drizzle-orm";
import { installSpbMap } from "./install-spb-map";
import { randomBytes } from "node:crypto";
import { todayKey } from "../domain/time";
import { moscowRoom, moscowRoomCatalog } from "../domain/moscow-floor";
import { db } from "./client";
import * as s from "./schema";
import { generateBookings, generateDeskBookings, generateFeedback } from "./seed-data/bookings";
import { DEPARTMENTS, DESKS, FLOOR_HEIGHT, FLOOR_WIDTH, FLOORS, OFFICES, ROOMS } from "./seed-data/office";
import { buildPeople, KEY_PEOPLE } from "./seed-data/people";
import { createRng } from "./seed-data/random";
import {
  HRBP_BY_DEPARTMENT,
  IT_BY_FLOOR,
  OFFICE_HOURS,
  OFFICE_MANAGER_BY_OFFICE,
  PRINTERS,
  SHARED_CONTACTS,
  TOPICS,
} from "./seed-data/services";

/* Демо-данные строятся относительно «сегодня»: в любой день показа офис живой.
   Запуск: npm run db:seed (или npm run setup — схема + данные). */

async function inChunks<T>(rows: T[], size: number, insert: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += size) {
    await insert(rows.slice(i, i + size));
  }
}

async function clear() {
  await db.delete(s.deskInvites);
  await db.delete(s.activityLog);
  await db.delete(s.activityTypes);
  await db.delete(s.officeRequests);
  await db.delete(s.activitySignups);
  await db.delete(s.emailOutbox);
  await db.delete(s.notifications);
  await db.delete(s.meetingFeedback);
  await db.delete(s.bookingParticipants);
  await db.delete(s.bookings);
  await db.delete(s.series);
  await db.delete(s.contactAssignments);
  await db.delete(s.serviceTopics);
  await db.delete(s.officeHours);
  await db.delete(s.deskBookings);
  await db.delete(s.desks);
  await db.delete(s.printers);
  await db.delete(s.rooms);
  await db.delete(s.employees);
  await db.delete(s.departments);
  await db.delete(s.floors);
  await db.delete(s.offices);
}

async function main() {
  demoTarget();
  await db.run(sql`PRAGMA journal_mode=WAL`);
  const now = Date.now();
  const today = todayKey(now);
  const rng = createRng(20261102);
  const people = buildPeople(today, rng);
  const rooms = ROOMS.map(moscowRoomCatalog).map(r=>({...r,rect:moscowRoom(r.id)?.bounds??r.rect}));
  const generated = generateBookings({ now, todayKey: today, rooms, people, rng });
  const feedback = generateFeedback({ bookings: generated.bookings, participants: generated.participants, now, rng });
  const heads = new Map(KEY_PEOPLE.filter((p) => p.isHead).map((p) => [p.departmentId, p.id]));

  await clear();

  await db.insert(s.offices).values(OFFICES.map((o) => ({ ...o })));
  await db.insert(s.floors).values(
    FLOORS.map((f) => ({
      id: f.id,
      officeId: f.officeId,
      level: f.level,
      name: f.name,
      width: FLOOR_WIDTH,
      height: FLOOR_HEIGHT,
      layout: f.layout,
    })),
  );
  await db.insert(s.departments).values(
    DEPARTMENTS.map((d) => ({ ...d, headId: heads.get(d.id) ?? null, email: `${d.id}@example.invalid` })),
  );
  await inChunks(
    people.map((p) => ({ ...p, calendarToken: randomBytes(18).toString("base64url") })),
    100,
    (chunk) => db.insert(s.employees).values(chunk),
  );
  await db.insert(s.rooms).values(rooms.map((r) => ({ ...r, isActive: true })));
  const officeOfFloor = new Map(FLOORS.map((f) => [f.id, f.officeId]));
  await db.insert(s.printers).values(
    PRINTERS.map((p) => ({
      ...p,
      features: [...p.features],
      officeOwnerId: OFFICE_MANAGER_BY_OFFICE[officeOfFloor.get(p.floorId) ?? "spb"],
      itOwnerId: IT_BY_FLOOR[p.floorId],
      // На демо один принтер уже «с проблемой» — видно, как статус живёт
      ...(p.id === "pr-f4-color" ? { status: "low_toner" as const, statusUpdatedAt: now - 40 * 60_000, statusUpdatedBy: "e-demo05" } : {}),
    })),
  );
  await db.insert(s.desks).values(DESKS.map((d) => ({ ...d, features: [...d.features] })));
  await db.insert(s.officeHours).values(OFFICE_HOURS);
  await db.insert(s.serviceTopics).values(TOPICS);
  await db.insert(s.contactAssignments).values(
    DEPARTMENTS.flatMap((d) => {
      const officeId = FLOORS.find((f) => f.id === d.floorId)?.officeId ?? "spb";
      return [
        { departmentId: d.id, role: "hrbp" as const, employeeId: HRBP_BY_DEPARTMENT[d.id] },
        { departmentId: d.id, role: "it" as const, employeeId: IT_BY_FLOOR[d.floorId] },
        ...Object.entries(SHARED_CONTACTS).map(([role, employeeId]) => ({
          departmentId: d.id,
          role: role as keyof typeof SHARED_CONTACTS,
          employeeId: role === "office" ? OFFICE_MANAGER_BY_OFFICE[officeId] : employeeId,
        })),
      ];
    }),
  );
  if (generated.series.length > 0) await db.insert(s.series).values(generated.series);
  await inChunks(generated.bookings, 200, (chunk) => db.insert(s.bookings).values(chunk));
  await inChunks(generated.participants, 500, (chunk) =>
    db.insert(s.bookingParticipants).values(chunk).onConflictDoNothing(),
  );
  await db.insert(s.deskBookings).values(generateDeskBookings({ now, todayKey: today, people, desks: DESKS }));
  await inChunks(feedback, 500, (chunk) => db.insert(s.meetingFeedback).values(chunk).onConflictDoNothing());
  await db.insert(s.notifications).values([
    {
      id: "n-welcome",
      employeeId: "e-demo22",
      kind: "info",
      title: "Добро пожаловать в Office Booking Hub!",
      body: "Здесь можно забронировать переговорку, найти коллег на карте и записаться к своему HR.",
      href: "/contacts",
      createdAt: now - 3 * 3_600_000,
      readAt: null,
    },
    {
      id: "n-onboarding",
      employeeId: "e-demo22",
      kind: "invite",
      title: "Знакомство с офисом",
      body: "Найдите переговорную на первом этаже и посмотрите маршрут от входа.",
      href: "/map?focus=room:spb-1-meeting",
      createdAt: now - 2 * 3_600_000,
      readAt: null,
    },
    {
      id: "n-planning",
      employeeId: "e-demo22",
      kind: "reminder",
      title: "Запланируйте встречу команды",
      body: "Сравните свободные интервалы и выберите подходящую переговорную.",
      href: "/rooms",
      createdAt: now - 30 * 60_000,
      readAt: null,
    },
  ]);

  const spbMap = await installSpbMap(true);
  const confirmed = generated.bookings.filter((b) => b.status === "confirmed").length;
  process.stdout.write(
    [
      `Сид готов (${today}):`,
      `  офисов ${OFFICES.length}, этажей ${FLOORS.length + spbMap.floors}, отделов ${DEPARTMENTS.length + spbMap.departments}, сотрудников ${people.length + spbMap.people}, переговорок ${ROOMS.length + spbMap.rooms}`,
      `  броней ${generated.bookings.length} (активных ${confirmed}), серий ${generated.series.length}, тем «к кому обратиться» ${TOPICS.length}`,
      `  ответов на опрос после встреч ${feedback.length}`,
      "",
    ].join("\n"),
  );
}

main().catch((error: unknown) => {
  process.stderr.write(`Ошибка сида: ${error instanceof Error ? error.stack : String(error)}\n`);
  process.exit(1);
});
