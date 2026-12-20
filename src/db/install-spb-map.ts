import { and, eq, inArray, sql } from "drizzle-orm";
import { SPB_FLOORS, SPB_ROOMS, spbDepartmentId } from "../domain/spb-floor";
import { addDaysKey, atLocal, todayKey, weekdayOf } from "../domain/time";
import { db } from "./client";
import { desks, departments, employees, floors, offices, rooms, printers, bookings, bookingParticipants, deskBookings } from "./schema";

const firstNames = ["Алексей", "Андрей", "Антон", "Артём", "Борис", "Вадим", "Виктор", "Георгий", "Денис", "Евгений", "Иван", "Илья", "Кирилл", "Леонид", "Максим", "Михаил", "Никита", "Олег", "Павел", "Роман", "Семён", "Станислав", "Фёдор", "Юрий"];
const lastNames = ["Абрамов", "Белов", "Власов", "Громов", "Демидов", "Ершов", "Жданов", "Зимин", "Исаев", "Калинин", "Ларин", "Миронов", "Новиков", "Осипов", "Панов", "Рыбаков", "Семёнов", "Титов", "Фомин", "Чернов"];

export async function installSpbMap(includeDemoHistory = false) {
  const columns = await db.all<{name: string}>(sql`PRAGMA table_info(desk_bookings)`);
  if (!columns.some(c => c.name === "start_min")) await db.run(sql`ALTER TABLE desk_bookings ADD COLUMN start_min INTEGER NOT NULL DEFAULT 480`);
  if (!columns.some(c => c.name === "end_min")) await db.run(sql`ALTER TABLE desk_bookings ADD COLUMN end_min INTEGER NOT NULL DEFAULT 1260`);
  await db.run(sql`CREATE TABLE IF NOT EXISTS office_requests (
    id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL, resource TEXT NOT NULL, author TEXT NOT NULL,
    owner TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', detail TEXT NOT NULL DEFAULT '',
    start INTEGER, end INTEGER, created_at INTEGER NOT NULL)`);
  await db.run(sql`CREATE UNIQUE INDEX IF NOT EXISTS unique_join_request ON office_requests(author,resource) WHERE kind = 'join'`);
  const people: (typeof employees.$inferInsert)[] = [];
  const teams: (typeof departments.$inferInsert)[] = [];
  for (const floor of SPB_FLOORS) {
    for (const zone of floor.workZones) {
      const departmentId = spbDepartmentId(floor.id, zone.key);
      if (zone.key === "open" || !departmentId.startsWith("spb-")) continue;
      const headId = `${departmentId}-1`;
      teams.push({
        id: departmentId, floorId: floor.id, name: zone.name, shortName: zone.name, zone: zone.zone,
        description: `${zone.name} · ${floor.level}-й этаж петербургского офиса.`,
        email: `${departmentId}@example.invalid`, chat: "", color: "#238348",
        askAbout: [zone.name], headId,
      });
      for (const [index, seat] of zone.seats.entries()) {
        const serial = people.length;
        const id = `${departmentId}-${index + 1}`;
        people.push({
          id, floorId: floor.id, departmentId, fullName: `${firstNames[serial % firstNames.length]} ${lastNames[(serial * 7 + Math.floor(serial / firstNames.length)) % lastNames.length]}`,
          position: zone.position ?? (index === 0 ? "Руководитель команды" : "Специалист"),
          managerId: index === 0 ? null : headId, deskX: seat.x, deskY: seat.y, email: `${id}@example.invalid`,
          phone: "", telegram: "", roles: [], about: "Демонстрационный профиль для карты офиса.",
          hiredAt: "2026-01-12", avatarHue: (serial * 29 + 113) % 360,
        });
      }
    }
  }

  await db.transaction(async (tx) => {
    await tx.update(offices).set({ address: "БЦ «Нева»" })
      .where(and(eq(offices.id, "spb"), eq(offices.address, "БЦ «Нева», 3–5 этажи")));
    for (const { id, officeId, level, name, width, height, layout } of SPB_FLOORS) {
      await tx.insert(floors).values({ id, officeId, level, name, width, height, layout })
        .onConflictDoUpdate({ target: floors.id, set: { level, name, width, height, layout } });
    }
    await tx.insert(departments).values(teams).onConflictDoUpdate({
      target: departments.id,
      set: { zone: sql`excluded.zone`, description: sql`excluded.description` },
      setWhere: and(inArray(departments.floorId, ["f1", "f7", "f8"]), eq(departments.floorId, sql`excluded.floor_id`)),
    });
    for (let index = 0; index < people.length; index += 30) {
      await tx.insert(employees).values(people.slice(index, index + 30)).onConflictDoUpdate({
        target: employees.id,
        set: { deskX: sql`excluded.desk_x`, deskY: sql`excluded.desk_y` },
        setWhere: and(inArray(employees.floorId, ["f1", "f7", "f8"]), eq(employees.floorId, sql`excluded.floor_id`)),
      });
    }
    await tx.insert(rooms).values(SPB_ROOMS).onConflictDoUpdate({
      target: rooms.id,
      set: {capacity:sql`excluded.capacity`,equipment:sql`excluded.equipment`, rect: sql`excluded.rect`, name: sql`excluded.name`, description: sql`excluded.description` },
      setWhere: eq(rooms.floorId, sql`excluded.floor_id`),
    });
    await tx.update(rooms).set({isActive:false}).where(inArray(rooms.id,["spb-7-meeting-3","spb-7-focus","climbing"]));
    await tx.update(rooms).set({ isActive: false }).where(inArray(rooms.floorId, ["f3", "f4", "f5"]));
    for (const floor of SPB_FLOORS.filter(f => f.level !== 1)) {
      for (const zone of floor.workZones) {
        const dep = spbDepartmentId(floor.id, zone.key);
        if (zone.key === "open") {
          const values = zone.seats.map(({ x, y }, i) => {
            const n = String(i + 1).padStart(2, "0");
            return { id: floor.id === "f7" && i < 6 ? "desk-f3-" + n : "desk-" + floor.id + "-" + n,
              floorId: floor.id, x, y, label: (floor.id === "f7" ? "П-" : "В-") + n,
              zone: "Опенспейс", features: ["Монитор 27″", "USB-C", "Регулируемое кресло"] };
          });
          await tx.insert(desks).values(values).onConflictDoUpdate({ target: desks.id,
            set: { floorId: floor.id, x: sql`excluded.x`, y: sql`excluded.y`, zone: "Опенспейс" } });
        } else if (!dep.startsWith("spb-")) {
          await tx.update(departments).set({ floorId: floor.id, zone: zone.zone }).where(eq(departments.id, dep));
          const members = await tx.select({ id: employees.id }).from(employees).where(eq(employees.departmentId, dep)).orderBy(employees.id);
          for (const [i, person] of members.entries()) {
            const seat = zone.seats[i];
            if (!seat) throw Error("Недостаточно мест в отделе " + dep);
            await tx.update(employees).set({ floorId: floor.id, deskX: seat.x, deskY: seat.y }).where(eq(employees.id, person.id));
          }
        }
      }
    }
    for (const [id, floorId, x, y] of [["pr-f3", "f1", 58, 331], ["pr-f4-color", "f7", 64, 211],
      ["pr-f4-mono", "f8", 64, 211], ["pr-f5", "f7", 1560, 560]] as const) {
      await tx.update(printers).set({ floorId, x, y, location: floorId==="f1" ? "Между СТП и офисом руководителя" : x === 64 ? "Опенспейс" : "У холла" }).where(eq(printers.id, id));
    }
    await tx.insert(printers).values(spbPrintZone).onConflictDoNothing();
    const now = Date.now();
    const today = todayKey(now);
    for (let day = includeDemoHistory ? -14 : 0; day < 8; day++) {
      const date = addDaysKey(today, day);
      if (weekdayOf(date) > 5) continue;
      for (const [i, room] of SPB_ROOMS.entries()) {
        const startAt = atLocal(date, 600 + ((i + day + 18) % 6) * 60);
        const id = "demo-spb-" + room.id + "-" + date;
        const organizerId = i >= 6 ? (i % 2 ? "e-demo14" : "spb-f8-analytics-1") : i % 2 ? "e-demo05" : "e-demo15";
        // Исправляем только автоматически созданные примеры старой версии.
        if (i >= 6) {
          const previous = i % 2 ? "e-demo05" : "e-demo15";
          const changed = await tx.update(bookings).set({ organizerId }).where(and(
            eq(bookings.id,id),eq(bookings.source,"seed"),eq(bookings.status,"confirmed"),
            eq(bookings.organizerId,previous),eq(bookings.roomId,room.id),
          )).returning({id:bookings.id});
          if (changed.length) {
            await tx.delete(bookingParticipants).where(and(eq(bookingParticipants.bookingId,id),eq(bookingParticipants.employeeId,previous)));
            await tx.insert(bookingParticipants).values({bookingId:id,employeeId:organizerId}).onConflictDoNothing();
          }
        }
        const conflict = await tx.select({ id: bookings.id }).from(bookings).where(and(eq(bookings.roomId, room.id),
          sql`${bookings.startAt} < ${startAt + 1800000} and ${bookings.endAt} > ${startAt}`)).limit(1);
        if (conflict.length) continue;
        await tx.insert(bookings).values({ id, roomId: room.id, title: i % 2 ? "Планирование команды" : "Встреча с коллегами",
          organizerId, typeId: "planning", startAt, endAt: startAt + 1800000, source: "seed",
          ...(day < 0 ? {
            createdAt: startAt - 86400000,
            requiresCheckin: true,
            status: (i - day) % 9 === 0 ? "released" as const : "confirmed" as const,
            checkedInAt: (i - day) % 9 === 0 ? null : startAt,
          } : { createdAt: now }),
        }).onConflictDoNothing();
        await tx.insert(bookingParticipants).values({ bookingId: id, employeeId: organizerId }).onConflictDoNothing();
      }
      if (!day) {
        for (const [i, deskId] of ["desk-f7-08", "desk-f8-12"].entries()) {
          const occupied = await tx.select().from(deskBookings).where(and(eq(deskBookings.dateKey, date), eq(deskBookings.deskId, deskId)));
          if (!occupied.length) await tx.insert(deskBookings).values({ id: "demo-" + deskId + date, deskId, dateKey: date,
            employeeId: i ? "spb-f8-analytics-1" : "spb-f8-analytics-2", status: "checked_in", createdAt: now, checkedInAt: now });
        }
      }
    }
  });
  return { floors: SPB_FLOORS.length, rooms: SPB_ROOMS.length, people: people.length, departments: teams.length };
}

export const spbPrintZone = [
      { id: "pr-spb8-print", floorId: "f7", x: 738, y: 256, name: "Принтер у WC",
        location: "В коридоре у WC, слева от 3D-принтера", model: "МФУ A4",
        features: ["A4", "Печать по пропуску"], officeOwnerId: "e-demo14", itOwnerId: "e-demo21" },
      { id: "pr-spb8-3d", floorId: "f7", x: 815, y: 256, name: "3D-принтер",
        location: "В коридоре у WC, справа от принтера", model: "3D-принтер",
        features: ["Объёмная печать"], officeOwnerId: "e-demo14", itOwnerId: "e-demo21" },
    ];
