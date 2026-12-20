import {corporate,getCurrentUser} from "@/server/session";
import {redirect} from "next/navigation";
import type { Metadata } from "next";
import { getOfficeData } from "@/server/queries/office";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { APP_ROLES } from "@/domain/catalog";
import { PersonAvatar } from "@/features/directory/person-avatar";
import { loginAsAction } from "@/server/actions/session-actions";

export const metadata: Metadata = { title: "Вход" };
export const dynamic = "force-dynamic";

/** Персонажи сценария демо — каждый показывает свою сторону хаба. */
const PERSONAS = [
  { id: "e-demo22", story: "Новичок: найти своего HR, понять планерки отдела, записаться с карты" },
  { id: "e-demo05", story: "Глава отдела разработки · назначить сотруднику место и время смены" },
  { id: "e-demo15", story: "HR бизнес-партнёр: часы приёма, записи сотрудников" },
  { id: "e-demo14", story: "Офис-менеджер: аналитика загрузки, неявки, управление комнатами" },
];

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if(corporate){
    if(await getCurrentUser())redirect("/");
    return <main className="mx-auto max-w-xl p-8"><h1 className="text-xl font-bold">Корпоративный вход</h1><p>Откройте хаб через корпоративный портал. Для управления занятиями нужна внутренняя сеть.</p></main>
  }
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : "/";
  const { people, departments: depts } = await getOfficeData();
  const deptName = new Map(depts.map((d) => [d.id, d.shortName]));
  const byId = new Map(people.map((p) => [p.id, p]));

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col px-4 py-10 sm:px-8">
      <Logo />
      <section className="mt-12 max-w-2xl">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Переговорки, люди и офис — в одном месте</h1>
        <p className="mt-4 text-lg text-muted-foreground">
          Демо-вход: выберите, от чьего имени посмотреть хаб. В рабочей версии здесь будет корпоративный вход (SSO).
        </p>
      </section>

      <section className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-2" aria-label="Сценарии демо">
        {PERSONAS.map(({ id, story }) => {
          const person = byId.get(id);
          if (!person) return null;
          return (
            <form key={id} action={loginAsAction}>
              <input type="hidden" name="employeeId" value={id} />
              <input type="hidden" name="next" value={next} />
              <button
                type="submit"
                className="group flex w-full items-start gap-4 rounded-3xl border bg-card p-5 text-left transition-all hover:-translate-y-0.5 hover:border-brand hover:shadow-[0_12px_32px_-16px_rgb(0_181_0/0.45)]"
              >
                <PersonAvatar person={person} size="lg" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-lg font-bold">{person.fullName}</span>
                    <ArrowRight className="size-5 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-brand" />
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {person.position} · {deptName.get(person.departmentId)} · {APP_ROLES[person.appRole]}
                  </span>
                  <span className="mt-2 block text-sm">{story}</span>
                </span>
              </button>
            </form>
          );
        })}
      </section>

      <details className="mt-8 rounded-3xl bg-surface p-5">
        <summary className="cursor-pointer font-semibold">Войти как любой другой сотрудник ({people.length})</summary>
        <ul className="mt-4 grid grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-3">
          {people.map((p) => (
            <li key={p.id}>
              <form action={loginAsAction}>
                <input type="hidden" name="employeeId" value={p.id} />
                <input type="hidden" name="next" value={next} />
                <button type="submit" className="flex w-full items-center gap-2 rounded-xl p-2 text-left text-sm hover:bg-card">
                  <PersonAvatar person={p} size="xs" />
                  <span className="truncate">{p.fullName}</span>
                  <span className="ml-auto truncate text-xs text-muted-foreground">{deptName.get(p.departmentId)}</span>
                </button>
              </form>
            </li>
          ))}
        </ul>
      </details>
    </main>
  );
}
