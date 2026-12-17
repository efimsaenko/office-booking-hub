import { isDateKey } from "@/domain/time";
import { z } from "zod";
import { EQUIPMENT_IDS, MEETING_TYPE_IDS } from "@/domain/catalog";

/* Схемы входных данных серверных экшенов: экшены — публичные POST-эндпоинты,
   поэтому всё, что приходит с клиента, проверяется здесь. */

const id = z.string().min(1).max(64);
const dateKey = z.string().refine(isDateKey, "Некорректная дата");
const minuteOfDay = z.number().int().min(0).max(24 * 60);

export const createBookingSchema = z.object({
  roomId: id.nullable(),
  title: z.string().trim().min(2, "Название слишком короткое").max(120, "Название слишком длинное"),
  typeId: z.enum(MEETING_TYPE_IDS),
  agenda: z.string().trim().max(2000).default(""),
  dateKey,
  startMin: minuteOfDay,
  endMin: minuteOfDay,
  participantIds: z.array(id).max(60, "Слишком много участников").default([]),
  departmentId: id.nullable().optional(),
  recurrence: z
    .object({
      weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7),
      count: z.number().int().min(2).max(26),
      intervalWeeks: z.number().int().min(1).max(4).default(1),
    })
    .nullable()
    .optional(),
  source: z.enum(["web", "map", "command"]).default("web"),
});
export type CreateBookingInput = z.input<typeof createBookingSchema>;

export const cancelBookingSchema = z.object({
  id,
  scope: z.enum(["one", "series"]).default("one"),
});

export const bookingIdSchema = z.object({ id });

export const extendBookingSchema = z.object({
  id,
  minutes: z.union([z.literal(15), z.literal(30), z.literal(60)]),
});

export const quickBookSchema = z.object({
  roomId: id,
  minutes: z.union([z.literal(15), z.literal(30), z.literal(60)]),
  title: z.string().trim().max(120).optional(),
  source: z.enum(["web", "map", "kiosk", "command"]).default("web"),
});

export const appointmentSchema = z.object({
  hostId: id,
  topicId: id.nullable().optional(),
  start: z.number().int().positive(),
  note: z.string().trim().max(1000).default(""),
});

export const findTimeSchema = z.object({
  participantIds: z.array(id).min(1).max(30),
  dateKey,
  durationMin: z.number().int().min(15).max(240),
  equipment: z.array(z.enum(EQUIPMENT_IDS as [string, ...string[]])).default([]),
});

export const suggestRoomsSchema = z.object({
  dateKey,
  startMin: minuteOfDay,
  endMin: minuteOfDay,
  attendees: z.number().int().min(1).max(60),
  equipment: z.array(z.string().max(32)).default([]),
  nearEmployeeId: id.nullable().optional(),
});

export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Проверьте введённые данные";
}
