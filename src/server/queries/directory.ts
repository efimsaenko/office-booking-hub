import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { contactAssignments, notifications, officeHours } from "@/db/schema";
import type { ContactRole } from "@/domain/catalog";
import type { OfficeHoursRule } from "@/domain/availability";

export interface MyContact {
  role: ContactRole;
  employeeId: string;
}

/** «Мои контакты»: кто мой HR, IT, бухгалтер… — по отделу сотрудника. */
export async function getContactsForDepartment(departmentId: string): Promise<MyContact[]> {
  const rows = await db
    .select({ role: contactAssignments.role, employeeId: contactAssignments.employeeId })
    .from(contactAssignments)
    .where(eq(contactAssignments.departmentId, departmentId));
  return rows;
}

export async function getAllAssignments() {
  return db.select().from(contactAssignments);
}

export async function getOfficeHours(employeeId: string): Promise<OfficeHoursRule[]> {
  return db
    .select({
      weekday: officeHours.weekday,
      startMin: officeHours.startMin,
      endMin: officeHours.endMin,
      slotMin: officeHours.slotMin,
    })
    .from(officeHours)
    .where(eq(officeHours.employeeId, employeeId));
}

export async function getSpecialistIds(): Promise<Set<string>> {
  const rows = await db.selectDistinct({ id: officeHours.employeeId }).from(officeHours);
  return new Set(rows.map((r) => r.id));
}

export async function getNotifications(employeeId: string, limit = 15) {
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.employeeId, employeeId))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
}

export async function countUnread(employeeId: string): Promise<number> {
  const rows = await db
    .select({ id: notifications.id })
    .from(notifications)
    .where(and(eq(notifications.employeeId, employeeId), isNull(notifications.readAt)));
  return rows.length;
}
