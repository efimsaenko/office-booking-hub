import "server-only";
import { SPB_ROOMS, assignedDepartments } from "@/domain/spb-floor";
import { asc, and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { db } from "@/db/client";
import { departments, desks, employees, floors, offices, printers, rooms, serviceTopics, officeRequests } from "@/db/schema";
import { MOSCOW_FIXED_SEATS, MOSCOW_HEIGHT, MOSCOW_LAYOUT, MOSCOW_PRINTER, MOSCOW_WIDTH, MOSCOW_ZONES, moscowRoom, moscowRoomCatalog } from "@/domain/moscow-floor";
import type { OfficeData, PersonDto, RoomDto, TopicDto } from "@/lib/types";

export const OFFICE_COOKIE = "hub_office";

/** Справочник офисов: небольшой, читаем целиком один раз на запрос. */
export const getOfficeData = cache(async (): Promise<OfficeData> => {
  const [officeRows, floorRows, roomRows, departmentRows, peopleRows, printerRows, deskRows, issues] = await Promise.all([
    db.select().from(offices).orderBy(asc(offices.city)),
    db.select().from(floors).orderBy(asc(floors.level)),
    db.select().from(rooms).orderBy(asc(rooms.name)),
    db.select().from(departments).orderBy(asc(departments.name)),
    db.select().from(employees).orderBy(asc(employees.fullName)),
    db.select().from(printers).orderBy(asc(printers.name)),
    db.select().from(desks).orderBy(asc(desks.label)),
    db.select({id:officeRequests.id, resource:officeRequests.resource}).from(officeRequests).where(and(eq(officeRequests.kind,"printer"),eq(officeRequests.status,"open"))),
  ]);
  const hidden = new Set([...Object.keys(assignedDepartments), "spb-f7-open", "spb-f8-open"]);
  const floorById = new Map(floorRows.map((f) => [f.id, f]));
  const moscowSeats = new Map(peopleRows.filter((p) => p.floorId === "m7").map((p, index) => [p.id, MOSCOW_FIXED_SEATS[index]]));
  const roomDtos: RoomDto[] = roomRows.filter(r => r.floorId === "m7" ? !!moscowRoom(r.id) : SPB_ROOMS.some(s => s.id === r.id && s.floorId === r.floorId)).map((r) => ({
    ...moscowRoomCatalog(r), capacity:r.capacity,
    rect: r.floorId === "m7" ? moscowRoom(r.id)?.bounds ?? r.rect : r.rect,
    officeId: floorById.get(r.floorId)?.officeId ?? "spb",
    floorLevel: floorById.get(r.floorId)?.level ?? 0,
  }));
  return {
    offices: officeRows.sort((a, b) => (a.id === "spb" ? -1 : b.id === "spb" ? 1 : 0)),
    floors: floorRows.filter(f => !["f3","f4","f5"].includes(f.id)).map((f) => f.id === "m7" ? { ...f, width: MOSCOW_WIDTH, height: MOSCOW_HEIGHT, layout: MOSCOW_LAYOUT } : f),
    rooms: roomDtos.sort((a, b) => a.floorLevel - b.floorLevel || a.name.localeCompare(b.name, "ru")),
    departments: departmentRows.filter(d => !hidden.has(d.id)).map((d) => d.floorId === "m7" && MOSCOW_ZONES[d.id] ? { ...d, zone: MOSCOW_ZONES[d.id] } : d),
    // Секрет календарной подписки в браузер не отдаём
    people: peopleRows.filter(p => !hidden.has(p.departmentId)).map(({ calendarToken: _token, ...p }) => {
      void _token;
      const seat = moscowSeats.get(p.id);
      return seat ? { ...p, deskX: seat.x, deskY: seat.y } : p;
    }) as PersonDto[],
    printers: printerRows
      .map((p) => ({ ...p, ticket: issues.find(i=>i.resource===p.id)?.id.slice(0,6), ...(p.id === "pr-m7" ? { ...MOSCOW_PRINTER, name: "МФУ у кухни", location: "Зона печати напротив кухни" } : {}), officeId: floorById.get(p.floorId)?.officeId ?? "spb", floorLevel: floorById.get(p.floorId)?.level ?? 0 }))
      .sort((a, b) => a.floorLevel - b.floorLevel || a.name.localeCompare(b.name, "ru")),
    desks: deskRows.filter(d => d.floorId !== "m7" || d.id.startsWith("desk-m7-open-")).map((d) => ({
      ...d,
      officeId: floorById.get(d.floorId)?.officeId ?? "spb",
      floorLevel: floorById.get(d.floorId)?.level ?? 0,
    })),
  };
});

export const getTopics = cache(async (): Promise<TopicDto[]> => {
  return db.select().from(serviceTopics).orderBy(asc(serviceTopics.category), asc(serviceTopics.title));
});

export function indexById<T extends { id: string }>(list: readonly T[]): Map<string, T> {
  return new Map(list.map((item) => [item.id, item]));
}

export interface OfficeScope {
  activeOfficeId: string;
  homeOfficeId: string;
}

/** Активный город: по умолчанию офис сотрудника, в командировке — выбранный справа сверху. */
export const getOfficeScope = cache(async (floorId: string): Promise<OfficeScope> => {
  const data = await getOfficeData();
  const homeOfficeId = data.floors.find((f) => f.id === floorId)?.officeId ?? data.offices[0]?.id ?? "spb";
  const requested = (await cookies()).get(OFFICE_COOKIE)?.value;
  const activeOfficeId = requested && data.offices.some((o) => o.id === requested) ? requested : homeOfficeId;
  return { activeOfficeId, homeOfficeId };
});

export function roomsInOffice(data: OfficeData, officeId: string): RoomDto[] {
  return data.rooms.filter((r) => r.officeId === officeId);
}
