import type { Metadata } from "next";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { MailClient } from "@/features/mail/mail-client";
import { PageHeader } from "@/features/shell/panel";
import { getInbox, getOutboxLog } from "@/server/queries/mail";
import { isAdmin, requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Почта" };

export default async function MailPage({ searchParams }: PageProps<"/mail">) {
  const user = await requireUser();
  const params = await searchParams;
  const showLog = params.view === "log" && isAdmin(user);
  const messages = showLog ? await getOutboxLog() : await getInbox(user.email);
  const smtp = Boolean(process.env.SMTP_URL);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Почта"
        description={
          smtp
            ? "Письма-приглашения уходят в корпоративную почту. Здесь — копия и статус доставки."
            : "Демо-ящик: так выглядят письма-приглашения с файлом .ics. Укажите SMTP_URL — и они уйдут в корпоративную почту."
        }
        actions={
          isAdmin(user) ? (
            <div className="flex gap-1 rounded-full bg-surface p-1">
              <Link href="/mail" className={cn("rounded-full px-3.5 py-1.5 text-sm font-semibold", !showLog ? "bg-card shadow-sm" : "text-muted-foreground")}>
                Мои письма
              </Link>
              <Link href="/mail?view=log" className={cn("rounded-full px-3.5 py-1.5 text-sm font-semibold", showLog ? "bg-card shadow-sm" : "text-muted-foreground")}>
                Журнал отправки
              </Link>
            </div>
          ) : undefined
        }
      />
      <MailClient messages={messages} showRecipient={showLog} />
    </div>
  );
}
