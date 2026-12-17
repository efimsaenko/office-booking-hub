"use server";

import { and, eq, isNull } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { employees, notifications, offices } from "@/db/schema";
import { safeNextPath } from "@/domain/text";
import { OFFICE_COOKIE } from "../queries/office";
import { corporate,getCurrentUser, SESSION_COOKIE, SESSION_MAX_AGE } from "../session";

const loginSchema = z.object({ employeeId: z.string().min(1).max(64) });

/** Демо-вход под выбранным сотрудником (в бою — SSO). */
export async function loginAsAction(formData: FormData): Promise<void> {
  if(corporate)redirect("/login");
  const parsed = loginSchema.safeParse({ employeeId: formData.get("employeeId") });
  if (!parsed.success) redirect("/login?error=invalid");
  const [user] = await db
    .select({ id: employees.id })
    .from(employees)
    .where(eq(employees.id, parsed.data.employeeId))
    .limit(1);
  if (!user) redirect("/login?error=unknown");
  const jar = await cookies();
  // Secure-cookie только по HTTPS: на демо в локальной сети хаб открывают по http://IP:3000
  const isHttps = (await headers()).get("x-forwarded-proto") === "https";
  jar.set(SESSION_COOKIE, user.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
    secure: isHttps,
  });
  redirect(safeNextPath(formData.get("next")));
}

export async function logoutAction(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect("/login");
}

const officeSchema = z.object({ officeId: z.string().min(1).max(32) });

/** Переключение города (командировка): данные хаба показываются по выбранному офису. */
export async function setActiveOfficeAction(raw: unknown): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Войдите, чтобы переключить офис" };
  const parsed = officeSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Некорректный офис" };
  const [office] = await db.select({ id: offices.id }).from(offices).where(eq(offices.id, parsed.data.officeId)).limit(1);
  if (!office) return { ok: false, error: "Такого офиса нет" };
  const isHttps = (await headers()).get("x-forwarded-proto") === "https";
  (await cookies()).set(OFFICE_COOKIE, office.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
    secure: isHttps,
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function markNotificationsReadAction(): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  await db
    .update(notifications)
    .set({ readAt: Date.now() })
    .where(and(eq(notifications.employeeId, user.id), isNull(notifications.readAt)));
  revalidatePath("/", "layout");
}
