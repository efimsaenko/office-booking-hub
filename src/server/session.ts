import "server-only";
import { eq } from "drizzle-orm";
import { signedIdentity } from "@/domain/identity";
import { cookies,headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db/client";
import { employees, type Employee } from "@/db/schema";

export const corporate = process.env.HUB_AUTH_MODE === "corporate";

export const SESSION_COOKIE = "hub_uid";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30;

export const getCurrentUser = cache(async (): Promise<Employee | null> => {
  const jar = await cookies();
  const h=await headers();
  const identity=corporate?signedIdentity(h.get("x-hub-id")??"",h.get("x-hub-time")??"",h.get("x-hub-zone")??"",h.get("x-hub-signature")??"",process.env.HUB_GATEWAY_KEY??"",Date.now()):null;
  const id = corporate?identity?.id:jar.get(SESSION_COOKIE)?.value;
  if (!id) return null;
  const user = await db.query.employees.findFirst({ where: eq(employees.id, id) });
  if(corporate && !identity?.internal && user)return {...user,appRole:"employee" as const};
  return user ?? null;
});

export async function requireUser(): Promise<Employee> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export function isAdmin(user: Pick<Employee, "appRole">): boolean {
  return user.appRole === "admin";
}
