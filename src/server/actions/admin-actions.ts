"use server";

import { and, eq, notInArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { getOfficeData } from "../queries/office";
import { rooms } from "@/db/schema";
import type { ActionResult } from "@/lib/types";
import { getCurrentUser, isAdmin } from "../session";
import { firstIssue } from "./schemas";

const updateRoomSchema = z.object({
  roomId: z.string().min(1).max(64),
  isActive: z.boolean().optional(),
  capacity: z.number().int().min(1, "Минимум 1 место").max(100, "Слишком много мест").optional(),
});

/** Офис-менеджер: закрыть комнату на ремонт или поправить вместимость. */
export async function updateRoomAction(raw: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user || !isAdmin(user)) return { ok: false, error: "Доступно только офис-менеджеру" };
  const parsed = updateRoomSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { roomId, ...patch } = parsed.data;
  if(!(await getOfficeData()).rooms.some(r=>r.id===roomId))return {ok:false,error:"Комната отсутствует в действующем плане"};
  if (Object.keys(patch).length === 0) return { ok: false, error: "Нечего сохранять" };
  const updated = await db.update(rooms).set(patch).where(and(eq(rooms.id, roomId), notInArray(rooms.floorId,["f3","f4","f5"]))).returning({ name: rooms.name });
  if (updated.length === 0) return { ok: false, error: "Переговорка не найдена" };
  revalidatePath("/", "layout");
  const message =
    patch.isActive === false
      ? `«${updated[0].name}» закрыта для бронирования`
      : patch.isActive === true
        ? `«${updated[0].name}» снова доступна`
        : `«${updated[0].name}»: сохранено`;
  return { ok: true, data: undefined, message };
}
