import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { emailOutbox, type EmailMessage } from "@/db/schema";

export async function countUnreadMail(email: string): Promise<number> {
  const rows = await db
    .select({ id: emailOutbox.id })
    .from(emailOutbox)
    .where(and(eq(emailOutbox.toEmail, email), isNull(emailOutbox.readAt)));
  return rows.length;
}

export async function getInbox(email: string, limit = 60): Promise<EmailMessage[]> {
  return db.select().from(emailOutbox).where(eq(emailOutbox.toEmail, email)).orderBy(desc(emailOutbox.createdAt)).limit(limit);
}

/** Журнал отправки для офис-менеджера: все письма и их статус доставки. */
export async function getOutboxLog(limit = 100): Promise<EmailMessage[]> {
  return db.select().from(emailOutbox).orderBy(desc(emailOutbox.createdAt)).limit(limit);
}

export async function getMailById(id: string): Promise<EmailMessage | null> {
  const [row] = await db.select().from(emailOutbox).where(eq(emailOutbox.id, id)).limit(1);
  return row ?? null;
}
