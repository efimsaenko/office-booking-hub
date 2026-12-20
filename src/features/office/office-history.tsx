import { and, desc, eq, inArray, or } from "drizzle-orm";
import { db } from "@/db/client";
import { officeRequests as requests, type Employee } from "@/db/schema";
import { formatDayShort, formatTime } from "@/domain/time";
import { permissions, roleNames } from "@/domain/access";
import { getOfficeData } from "@/server/queries/office";
import { corporate } from "@/server/session";

export async function OfficeHistory({ user, officeId }: { user: Employee; officeId: string }) {
  const directory = await getOfficeData();
  const printers = directory.printers.filter(p => p.officeId === officeId);
  const access = permissions(user);
  const teams = directory.departments.filter(d => access.canAssign(d.headId)).map(d => d.name);
  const tickets = await db.select().from(requests).where(and(
    eq(requests.kind, "printer"), inArray(requests.resource, printers.map(p => p.id)),
    user.appRole === "admin" ? undefined : or(eq(requests.author, user.id), eq(requests.owner, user.id))
  )).orderBy(desc(requests.createdAt)).limit(20);
  return <section className="space-y-4">
    <details className="rounded-3xl border bg-card p-5">
      <summary className="cursor-pointer font-semibold">Мои права · {roleNames[user.appRole]}</summary>
      <p className="mt-3 text-sm">Вход через {corporate ? "подписанный шлюз" : "демо-профиль"}. Источник роли — справочник сотрудников.
        Отдел — {directory.departments.find(d=>d.id===user.departmentId)?.name}.</p>
      <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
        <li className="rounded-2xl bg-surface p-3">Смены · {teams.join(", ") || "только своё место"}</li>
        <li className="rounded-2xl bg-surface p-3">Выгрузка броней · {access.roomReport ? "доступна" : "нет доступа"}</li>
        <li className="rounded-2xl bg-surface p-3">Списки и явка · {access.attendance ? "оба офиса" : "только личные записи"}</li>
      </ul>
      <p className="mt-3 text-sm text-muted-foreground">Руководитель назначает смены только в закреплённых отделах. HR без роли координатора не получает списки посещений. Изменение прав — через владельца справочника.</p>
    </details>
    <div id="tickets" className="scroll-mt-24 rounded-3xl border bg-card p-5">
      <h2 className="text-xl font-bold">Заявки по принтерам</h2>
      <p className="text-sm text-muted-foreground">Последние 20 доступных вам заявок этого офиса. Учёт внутри хаба, без отправки во внешнюю поддержку.</p>
      {!tickets.length && <p className="mt-3">Заявок пока нет. Выберите принтер и сообщите о проблеме.</p>}
      {tickets.map(t => <article key={t.id} className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm">
        <div><a className="font-semibold text-brand-text underline" href={"#printer-"+t.resource}>№{t.id.slice(0,6)} · {printers.find(p=>p.id===t.resource)?.name}</a>
        <p>{t.detail} · {formatDayShort(t.createdAt)} {formatTime(t.createdAt)}</p>
        <p>Исполнитель · {directory.people.find(p=>p.id===t.owner)?.fullName ?? "Служба офиса"}</p></div>
        <strong>{t.status==="open" ? "Назначена" : "Закрыта · принтер работает"}</strong>
      </article>)}
    </div>
  </section>;
}
