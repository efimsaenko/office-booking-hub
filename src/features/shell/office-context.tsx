"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type {
  DepartmentDto,
  DeskDto,
  FloorDto,
  OfficeData,
  OfficeDto,
  PersonDto,
  PrinterDto,
  RoomDto,
  TopicDto,
} from "@/lib/types";

interface OfficeContextValue extends OfficeData {
  joins: Map<string,string>;
  me: PersonDto;
  topics: TopicDto[];
  peopleById: Map<string, PersonDto>;
  roomsById: Map<string, RoomDto>;
  departmentsById: Map<string, DepartmentDto>;
  floorsById: Map<string, FloorDto>;
  printersById: Map<string, PrinterDto>;
  desksById: Map<string, DeskDto>;
  /** Город, который сейчас смотрит сотрудник (свой или командировка). */
  activeOffice: OfficeDto;
  homeOffice: OfficeDto;
  isTrip: boolean;
  officeOf: (floorId: string) => string;
  officeFloors: FloorDto[];
  officeRooms: RoomDto[];
  officeDepartments: DepartmentDto[];
  officePeople: PersonDto[];
  officePrinters: PrinterDto[];
  officeDesks: DeskDto[];
  /** Закреплённые за отделом сотрудника контакты: роль → человек (мой HR, IT…). */
  myContacts: { role: string; employeeId: string }[];
  myHr: PersonDto | null;
}

const OfficeContext = createContext<OfficeContextValue | null>(null);

/** Справочник офисов, текущий пользователь и активный город — доступны всем клиентским компонентам. */
export function OfficeProvider({
  office,
  joins,
  meId,
  topics,
  activeOfficeId,
  homeOfficeId,
  myContacts,
  children,
}: {
  office: OfficeData;
  joins: {resource:string;status:string}[];
  meId: string;
  topics: TopicDto[];
  activeOfficeId: string;
  homeOfficeId: string;
  myContacts: { role: string; employeeId: string }[];
  children: ReactNode;
}) {
  const value = useMemo<OfficeContextValue>(() => {
    const peopleById = new Map(office.people.map((p) => [p.id, p]));
    const floorsById = new Map(office.floors.map((f) => [f.id, f]));
    const me = peopleById.get(meId);
    if (!me) throw new Error("Текущий пользователь не найден в справочнике");
    const activeOffice = office.offices.find((o) => o.id === activeOfficeId) ?? office.offices[0];
    const homeOffice = office.offices.find((o) => o.id === homeOfficeId) ?? activeOffice;
    const officeOf = (floorId: string) => floorsById.get(floorId)?.officeId ?? homeOffice.id;
    return {
      ...office,
      joins: new Map(joins.map(r=>[r.resource,r.status])),
      me,
      topics,
      peopleById,
      roomsById: new Map(office.rooms.map((r) => [r.id, r])),
      departmentsById: new Map(office.departments.map((d) => [d.id, d])),
      floorsById,
      printersById: new Map(office.printers.map((p) => [p.id, p])),
      desksById: new Map(office.desks.map((d) => [d.id, d])),
      activeOffice,
      homeOffice,
      isTrip: activeOffice.id !== homeOffice.id,
      officeOf,
      officeFloors: office.floors.filter((f) => f.officeId === activeOffice.id),
      officeRooms: office.rooms.filter((r) => r.officeId === activeOffice.id),
      officeDepartments: office.departments.filter((d) => officeOf(d.floorId) === activeOffice.id),
      officePeople: office.people.filter((p) => officeOf(p.floorId) === activeOffice.id),
      officePrinters: office.printers.filter((p) => p.officeId === activeOffice.id),
      officeDesks: office.desks.filter((d) => d.officeId === activeOffice.id && d.isActive),
      myContacts,
      myHr: peopleById.get(myContacts.find((c) => c.role === "hrbp")?.employeeId ?? "") ?? null,
    };
  }, [office, joins, meId, topics, activeOfficeId, homeOfficeId, myContacts]);
  return <OfficeContext.Provider value={value}>{children}</OfficeContext.Provider>;
}

export function useOffice(): OfficeContextValue {
  const ctx = useContext(OfficeContext);
  if (!ctx) throw new Error("useOffice должен вызываться внутри OfficeProvider");
  return ctx;
}
