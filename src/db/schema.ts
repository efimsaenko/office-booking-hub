import { sql } from "drizzle-orm";
import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { BookingStatus } from "../domain/booking-rules";
import type {
  AppRole,
  ContactRole,
  MeetingTypeId,
  RoomKind,
  ServiceCategory,
} from "../domain/catalog";
import type { DeskBookingStatus } from "../domain/desks";
import type { DurationVerdict } from "../domain/feedback";
import type { PrinterStatus } from "../domain/printers";
import type { WeeklyRule } from "../domain/recurrence";
import type { Point, Segment } from "../domain/route";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type AreaKind =
  | "reception"
  | "kitchen"
  | "wc"
  | "lift"
  | "stairs"
  | "lounge"
  | "print"
  | "library"
  | "desks";

export interface FloorArea {
  kind: AreaKind;
  label: string;
  rect: Rect;
}

/** Геометрия этажа в условных единицах SVG. Реальный план подставляется заменой данных. */
export interface FloorLayout {
  outline: Rect;
  corridors: Rect[];
  areas: FloorArea[];
  start?: Point;
  walls?: Segment[];
  doors?: Segment[];
  obstacles?: Rect[];
}

export type BookingSource = "web" | "map" | "kiosk" | "command" | "seed" | "appointment" | "calendar";
export type NotificationKind = "invite" | "cancel" | "released" | "reminder" | "info" | "booked";
export type EmailStatus = "stored" | "sent" | "failed";
export type IcsMethod = "REQUEST" | "CANCEL";

/** Офисы компании: в каждом городе свои этажи, переговорки и отделы. */
export const offices = sqliteTable("offices", {
  id: text("id").primaryKey(),
  city: text("city").notNull(),
  shortName: text("short_name").notNull(),
  address: text("address").notNull(),
});

export const floors = sqliteTable("floors", {
  id: text("id").primaryKey(),
  officeId: text("office_id")
    .notNull()
    .default("spb")
    .references(() => offices.id),
  level: integer("level").notNull(),
  name: text("name").notNull(),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  layout: text("layout", { mode: "json" }).$type<FloorLayout>().notNull(),
});

export const departments = sqliteTable("departments", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  shortName: text("short_name").notNull(),
  description: text("description").notNull(),
  color: text("color").notNull(),
  floorId: text("floor_id")
    .notNull()
    .references(() => floors.id),
  zone: text("zone", { mode: "json" }).$type<Rect>().notNull(),
  headId: text("head_id"),
  askAbout: text("ask_about", { mode: "json" }).$type<string[]>().notNull(),
  email: text("email").notNull(),
  chat: text("chat").notNull(),
});

export const employees = sqliteTable(
  "employees",
  {
    id: text("id").primaryKey(),
    fullName: text("full_name").notNull(),
    position: text("position").notNull(),
    departmentId: text("department_id")
      .notNull()
      .references(() => departments.id),
    managerId: text("manager_id"),
    floorId: text("floor_id")
      .notNull()
      .references(() => floors.id),
    deskX: real("desk_x").notNull(),
    deskY: real("desk_y").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull(),
    telegram: text("telegram").notNull(),
    appRole: text("app_role").$type<AppRole>().notNull().default("employee"),
    roles: text("roles", { mode: "json" }).$type<ContactRole[]>().notNull(),
    about: text("about"),
    hiredAt: text("hired_at").notNull(),
    avatarHue: integer("avatar_hue").notNull(),
    /** Секрет личной ссылки-подписки на календарь (Outlook / Яндекс / Google). */
    calendarToken: text("calendar_token"),
  },
  (t) => [
    index("employees_department_idx").on(t.departmentId),
    uniqueIndex("employees_calendar_token_idx").on(t.calendarToken),
  ],
);

export const rooms = sqliteTable("rooms", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  floorId: text("floor_id")
    .notNull()
    .references(() => floors.id),
  kind: text("kind").$type<RoomKind>().notNull(),
  capacity: integer("capacity").notNull(),
  equipment: text("equipment", { mode: "json" }).$type<string[]>().notNull(),
  rect: text("rect", { mode: "json" }).$type<Rect>().notNull(),
  description: text("description").notNull(),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
});

/** Принтеры: место на плане и «живой» статус. О проблеме сообщает любой сотрудник,
    уведомление уходит ответственному: расходники — офис-менеджеру, железо и сеть — IT. */
export const printers = sqliteTable("printers", {
  id: text("id").primaryKey(),
  floorId: text("floor_id")
    .notNull()
    .references(() => floors.id),
  name: text("name").notNull(),
  location: text("location").notNull(),
  model: text("model").notNull(),
  features: text("features", { mode: "json" }).$type<string[]>().notNull(),
  x: real("x").notNull(),
  y: real("y").notNull(),
  officeOwnerId: text("office_owner_id")
    .notNull()
    .references(() => employees.id),
  itOwnerId: text("it_owner_id")
    .notNull()
    .references(() => employees.id),
  status: text("status").$type<PrinterStatus>().notNull().default("ok"),
  statusUpdatedAt: integer("status_updated_at"),
  statusUpdatedBy: text("status_updated_by").references(() => employees.id),
});

/** Места в опенспейсе для брони на день: флекс-зоны и места для командированных. */
export const desks = sqliteTable("desks", {
  id: text("id").primaryKey(),
  floorId: text("floor_id")
    .notNull()
    .references(() => floors.id),
  label: text("label").notNull(),
  zone: text("zone").notNull(),
  x: real("x").notNull(),
  y: real("y").notNull(),
  features: text("features", { mode: "json" }).$type<string[]>().notNull(),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
});

/** Бронь места на день. Неподтверждённая к 10:00 бронь освобождается, отметка — по QR на месте. */
export const deskBookings = sqliteTable(
  "desk_bookings",
  {
    id: text("id").primaryKey(),
    deskId: text("desk_id")
      .notNull()
      .references(() => desks.id),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.id),
    dateKey: text("date_key").notNull(),
    startMin: integer("start_min").notNull().default(480),
    endMin: integer("end_min").notNull().default(1260),
    status: text("status").$type<DeskBookingStatus>().notNull(),
    createdAt: integer("created_at").notNull(),
    confirmedAt: integer("confirmed_at"),
    checkedInAt: integer("checked_in_at"),
    /** Когда попросили подтвердить — напоминаем один раз. */
    confirmRequestedAt: integer("confirm_requested_at"),
  },
  (t) => [index("desk_bookings_desk_date_idx").on(t.deskId, t.dateKey), index("desk_bookings_employee_date_idx").on(t.employeeId, t.dateKey)],
);

export const activitySignups = sqliteTable("activity_signups", {
  attended: integer("attended",{mode:"boolean"}),
  activityId: text("activity_id").notNull(),
  startAt: integer("start_at").notNull(),
  employeeId: text("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" }),
}, (table) => [primaryKey({ columns: [table.employeeId, table.startAt, table.activityId] })]);

export const series = sqliteTable("series", {
  id: text("id").primaryKey(),
  rule: text("rule", { mode: "json" }).$type<WeeklyRule>().notNull(),
  createdAt: integer("created_at").notNull(),
});

export const bookings = sqliteTable(
  "bookings",
  {
    id: text("id").primaryKey(),
    roomId: text("room_id").references(() => rooms.id),
    title: text("title").notNull(),
    typeId: text("type_id").$type<MeetingTypeId>().notNull(),
    agenda: text("agenda").notNull().default(""),
    departmentId: text("department_id"),
    organizerId: text("organizer_id")
      .notNull()
      .references(() => employees.id),
    hostId: text("host_id").references(() => employees.id),
    topicId: text("topic_id"),
    startAt: integer("start_at").notNull(),
    endAt: integer("end_at").notNull(),
    seriesId: text("series_id"),
    status: text("status").$type<BookingStatus>().notNull().default("confirmed"),
    requiresCheckin: integer("requires_checkin", { mode: "boolean" }).notNull().default(false),
    checkedInAt: integer("checked_in_at"),
    source: text("source").$type<BookingSource>().notNull().default("web"),
    /** UID события из внешнего календаря (Outlook / Exchange) — для обновлений и отмен. */
    externalUid: text("external_uid"),
    /** Когда ушло напоминание за час — чтобы не напомнить дважды. */
    reminderSentAt: integer("reminder_sent_at"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    index("bookings_external_uid_idx").on(t.externalUid),
    index("bookings_room_time_idx").on(t.roomId, t.startAt),
    index("bookings_start_idx").on(t.startAt),
    index("bookings_organizer_idx").on(t.organizerId),
    index("bookings_host_idx").on(t.hostId),
    index("bookings_series_idx").on(t.seriesId),
  ],
);

export const bookingParticipants = sqliteTable(
  "booking_participants",
  {
    bookingId: text("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.id),
  },
  (t) => [
    primaryKey({ columns: [t.bookingId, t.employeeId] }),
    index("participants_employee_idx").on(t.employeeId),
  ],
);

export const officeHours = sqliteTable(
  "office_hours",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.id),
    weekday: integer("weekday").notNull(),
    startMin: integer("start_min").notNull(),
    endMin: integer("end_min").notNull(),
    slotMin: integer("slot_min").notNull(),
  },
  (t) => [index("office_hours_employee_idx").on(t.employeeId)],
);

export const serviceTopics = sqliteTable("service_topics", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  category: text("category").$type<ServiceCategory>().notNull(),
  description: text("description").notNull(),
  keywords: text("keywords", { mode: "json" }).$type<string[]>().notNull(),
  role: text("role").$type<ContactRole>().notNull(),
  departmentId: text("department_id")
    .notNull()
    .references(() => departments.id),
  canBook: integer("can_book", { mode: "boolean" }).notNull().default(true),
  sla: text("sla").notNull(),
});

/** «Кто мой HR»: за каждым отделом закреплён специалист по каждой роли. */
export const contactAssignments = sqliteTable(
  "contact_assignments",
  {
    departmentId: text("department_id")
      .notNull()
      .references(() => departments.id),
    role: text("role").$type<ContactRole>().notNull(),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.id),
  },
  (t) => [primaryKey({ columns: [t.departmentId, t.role] })],
);

/** Опрос после встречи: «была ли полезна» и «хватило ли времени» — по одному ответу от участника. */
export const meetingFeedback = sqliteTable(
  "meeting_feedback",
  {
    bookingId: text("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.id),
    useful: integer("useful", { mode: "boolean" }).notNull(),
    duration: text("duration").$type<DurationVerdict>().notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.bookingId, t.employeeId] })],
);

export const notifications = sqliteTable(
  "notifications",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.id),
    kind: text("kind").$type<NotificationKind>().notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    href: text("href"),
    createdAt: integer("created_at").notNull(),
    readAt: integer("read_at"),
  },
  (t) => [index("notifications_employee_idx").on(t.employeeId, t.createdAt)],
);

/** Исходящие письма с приглашениями (.ics). Без SMTP письма остаются здесь — их видно на странице «Почта». */
export const emailOutbox = sqliteTable(
  "email_outbox",
  {
    id: text("id").primaryKey(),
    bookingId: text("booking_id"),
    toEmail: text("to_email").notNull(),
    toName: text("to_name").notNull(),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    ics: text("ics"),
    method: text("method").$type<IcsMethod>(),
    status: text("status").$type<EmailStatus>().notNull(),
    error: text("error"),
    createdAt: integer("created_at").notNull(),
    readAt: integer("read_at"),
  },
  (t) => [index("email_outbox_to_idx").on(t.toEmail, t.createdAt)],
);

export type Office = typeof offices.$inferSelect;
export type EmailMessage = typeof emailOutbox.$inferSelect;
export type NewMeetingFeedback = typeof meetingFeedback.$inferInsert;
export type Printer = typeof printers.$inferSelect;
export type Desk = typeof desks.$inferSelect;
export type DeskBooking = typeof deskBookings.$inferSelect;
export type NewDeskBooking = typeof deskBookings.$inferInsert;
export type Floor = typeof floors.$inferSelect;
export type Department = typeof departments.$inferSelect;
export type Employee = typeof employees.$inferSelect;
export type Room = typeof rooms.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type NewBooking = typeof bookings.$inferInsert;
export type OfficeHours = typeof officeHours.$inferSelect;
export type ServiceTopic = typeof serviceTopics.$inferSelect;
export type ContactAssignment = typeof contactAssignments.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type Series = typeof series.$inferSelect;

export const officeRequests = sqliteTable("office_requests", {
  id: text("id").primaryKey(),
  kind: text("kind").$type<"printer" | "join" | "massage">().notNull(),
  resource: text("resource").notNull(),
  author: text("author").notNull(),
  owner: text("owner").notNull(),
  status: text("status").notNull().default("open"),
  detail: text("detail").notNull().default(""),
  start: integer("start"),
  end: integer("end"),
  createdAt: integer("created_at").notNull(),
}, t => [uniqueIndex("one_open_printer_ticket").on(t.resource).where(sql`kind = 'printer' AND status = 'open'`), uniqueIndex("unique_join_request").on(t.author, t.resource).where(sql`kind = 'join'`)]);

export const activityTypes = sqliteTable("activity_types", {
  id: text("id").primaryKey(),
  definition: text("definition", { mode: "json" }).$type<import("../domain/activity-policy").ActivityDefinition>().notNull(),
});
export const activityLog = sqliteTable("activity_log", {
  id: text("id").primaryKey(),
  actor: text("actor").notNull(),
  subject: text("subject").notNull(),
  activity: text("activity").notNull(),
  start: integer("start").notNull(),
  action: text("action").notNull(),
  reason: text("reason"),
  created: integer("created").notNull(),
},t=>[index("activity_actor_time").on(t.actor,t.created)]);
export const deskInvites = sqliteTable("desk_invites",{
  booking:text("booking").notNull(),
  recipient:text("recipient").notNull(),
  sender:text("sender").notNull(),
  created:integer("created").notNull(),
},t=>[primaryKey({columns:[t.booking,t.recipient]})]);
