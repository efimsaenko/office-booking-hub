"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { officeRequests, printers } from "@/db/schema";
import { issueOwnerRole, PRINTER_ISSUES, PRINTER_STATUSES } from "@/domain/printers";
import type { ActionResult } from "@/lib/types";
import { notify } from "../booking-service";
import { getOfficeData } from "../queries/office";
import { getCurrentUser, isAdmin } from "../session";

const issueSchema = z.object({ printerId: z.string().min(1).max(64), status: z.enum(PRINTER_ISSUES) });
const resolveSchema = z.object({ printerId: z.string().min(1).max(64) });

/** «Нет бумаги», «замятие»…: статус сразу виден всем, ответственный получает уведомление. */
export async function reportPrinterIssueAction(raw: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Войдите, чтобы сообщить о проблеме" };
  const parsed = issueSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Некорректная проблема" };
  const office = await getOfficeData();
  const printer = office.printers.find((p) => p.id === parsed.data.printerId);
  if (!printer) return { ok: false, error: "Принтер не найден" };

  const ownerId = issueOwnerRole(parsed.data.status) === "office" ? printer.officeOwnerId : printer.itOwnerId;
  const owner = office.people.find((p) => p.id === ownerId);
  if (printer.ticket) {
    return { ok:true, data:undefined, message: `Уже есть открытая заявка №${printer.ticket}. Статус в разделе «Об офисе».` };
  }
  if (printer.status === parsed.data.status) {
    return { ok: true, data: undefined, message: `Уже известно — ${owner?.fullName ?? "ответственный"} в курсе` };
  }

  const now = Date.now();
  const label = PRINTER_STATUSES[parsed.data.status].label;
  const ticket = crypto.randomUUID();
  const created = await db.transaction(async (tx) => {

    const [inserted] = await tx.insert(officeRequests).values({ id: ticket, resource: printer.id, kind: "printer", author: user.id, owner: ownerId, detail: label, createdAt: now }).onConflictDoNothing().returning({id:officeRequests.id});
    if (!inserted) return false;
    await tx
      .update(printers)
      .set({ status: parsed.data.status, statusUpdatedAt: now, statusUpdatedBy: user.id })
      .where(eq(printers.id, printer.id));
    if (ownerId !== user.id) {
      await notify(
        tx,
        [ownerId],
        {
          kind: "info",
          title: `Заявка №${ticket.slice(0, 6)} · ${label}: ${printer.name}`,
          body: `${printer.location}, ${printer.floorLevel} этаж — сообщил(а) ${user.fullName}`,
          href: `/office#printer-${printer.id}`,
        },
        now,
      );
    }
    return true;
  });
  revalidatePath("/", "layout");
  if(!created) return {ok:true,data:undefined,message:"Заявка уже зарегистрирована. Откройте раздел «Об офисе»."};
  return { ok: true, data: undefined, message: `Заявка №${ticket.slice(0, 6)} создана. Передали ответственному: ${owner?.fullName ?? "офис-менеджер"}` };
}

/** Отметить «снова работает» может ответственный, администратор или тот, кто сообщил о проблеме. */
export async function resolvePrinterAction(raw: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Войдите, чтобы обновить статус" };
  const parsed = resolveSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Некорректный принтер" };
  const office = await getOfficeData();
  const printer = office.printers.find((p) => p.id === parsed.data.printerId);
  if (!printer) return { ok: false, error: "Принтер не найден" };
  const allowed = isAdmin(user) || [printer.officeOwnerId, printer.itOwnerId, printer.statusUpdatedBy].includes(user.id);
  if (!allowed) return { ok: false, error: "Отметить исправленным может офис-менеджер, IT или тот, кто сообщил о проблеме" };

  await db.transaction(async tx => {
    const closed = await tx.update(officeRequests).set({ status: "resolved", end:Date.now() }).where(and(eq(officeRequests.kind, "printer"), eq(officeRequests.resource, printer.id), eq(officeRequests.status, "open"))).returning();
    for (const t of closed) if (user.id !== t.author) await notify(tx,[t.author],{kind:"info",title:"Заявка №"+t.id.slice(0,6)+" закрыта",body:printer.name+" · принтер снова работает",href:"/office#tickets"},Date.now());
    await tx.update(printers)
    .set({ status: "ok", statusUpdatedAt: Date.now(), statusUpdatedBy: user.id })
    .where(eq(printers.id, printer.id));
  });
  revalidatePath("/", "layout");
  return { ok: true, data: undefined, message: "Принтер снова работает — статус обновлён для всех" };
}
