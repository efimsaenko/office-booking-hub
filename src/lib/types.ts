/* Сериализуемые структуры, которые сервер передаёт в клиентские компоненты. */
import type { BookingStatus } from "@/domain/booking-rules";
import type { DeskBookingStatus } from "@/domain/desks";
import type { AppRole, ContactRole, MeetingTypeId, RoomKind } from "@/domain/catalog";
import type { PrinterStatus } from "@/domain/printers";
import type { RoomState } from "@/domain/rooms";
import type { FloorLayout, Rect } from "@/db/schema";

export interface OfficeDto {
  id: string;
  city: string;
  shortName: string;
  address: string;
}

export interface FloorDto {
  id: string;
  officeId: string;
  level: number;
  name: string;
  width: number;
  height: number;
  layout: FloorLayout;
}

export interface DepartmentDto {
  id: string;
  name: string;
  shortName: string;
  description: string;
  color: string;
  floorId: string;
  zone: Rect;
  headId: string | null;
  askAbout: string[];
  email: string;
  chat: string;
}

export interface PersonDto {
  id: string;
  fullName: string;
  position: string;
  departmentId: string;
  managerId: string | null;
  floorId: string;
  deskX: number;
  deskY: number;
  email: string;
  phone: string;
  telegram: string;
  appRole: AppRole;
  roles: ContactRole[];
  about: string | null;
  hiredAt: string;
  avatarHue: number;
}

export interface RoomDto {
  id: string;
  name: string;
  floorId: string;
  officeId: string;
  floorLevel: number;
  kind: RoomKind;
  capacity: number;
  equipment: string[];
  rect: Rect;
  description: string;
  isActive: boolean;
}

export interface BookingDto {
  id: string;
  roomId: string | null;
  title: string;
  typeId: MeetingTypeId;
  agenda: string;
  departmentId: string | null;
  organizerId: string;
  hostId: string | null;
  topicId: string | null;
  start: number;
  end: number;
  seriesId: string | null;
  seriesLabel: string | null;
  status: BookingStatus;
  requiresCheckin: boolean;
  checkedInAt: number | null;
  participantIds: string[];
}

export interface RoomStatusDto {
  roomId: string;
  state: RoomState;
  current: BookingDto | null;
  next: BookingDto | null;
  busyUntil: number | null;
  freeUntil: number | null;
}

export interface TopicDto {
  id: string;
  title: string;
  category: string;
  description: string;
  keywords: string[];
  role: ContactRole;
  departmentId: string;
  canBook: boolean;
  sla: string;
}

export interface PrinterDto {
  ticket?: string;
  id: string;
  floorId: string;
  officeId: string;
  floorLevel: number;
  name: string;
  location: string;
  model: string;
  features: string[];
  x: number;
  y: number;
  officeOwnerId: string;
  itOwnerId: string;
  status: PrinterStatus;
  statusUpdatedAt: number | null;
  statusUpdatedBy: string | null;
}

export interface DeskDto {
  id: string;
  floorId: string;
  officeId: string;
  floorLevel: number;
  label: string;
  zone: string;
  x: number;
  y: number;
  features: string[];
  isActive: boolean;
}

export interface DeskBookingDto {
  startMin: number;
  endMin: number;
  id: string;
  deskId: string;
  employeeId: string;
  dateKey: string;
  status: DeskBookingStatus;
  confirmedAt: number | null;
  checkedInAt: number | null;
}

export interface OfficeData {
  offices: OfficeDto[];
  floors: FloorDto[];
  rooms: RoomDto[];
  departments: DepartmentDto[];
  people: PersonDto[];
  printers: PrinterDto[];
  desks: DeskDto[];
}

export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; details?: string[] };
