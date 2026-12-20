import { OfficeHistory } from "@/features/office/office-history";
import type { Metadata } from "next";
import { Droplets, Wrench } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { isPrinterProblem, PRINT_GUIDE, PRINT_QUEUE_PATH } from "@/domain/printers";
import { plural } from "@/domain/text";
import { PersonAvatar } from "@/features/directory/person-avatar";
import { PrinterCard } from "@/features/office/printer-card";
import { PageHeader } from "@/features/shell/panel";
import type { PersonDto } from "@/lib/types";
import { getOfficeData, getOfficeScope, indexById } from "@/server/queries/office";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Об офисе" };

/** Живая информация об офисе: где принтеры и работают ли они, как печатать, кто поможет. */
export default async function OfficePage() {
  const user = await requireUser();
  const [office, scope] = await Promise.all([getOfficeData(), getOfficeScope(user.floorId)]);
  const current = office.offices.find((o) => o.id === scope.activeOfficeId) ?? office.offices[0];
  const printers = office.printers.filter((p) => p.officeId === current.id);
  const broken = printers.filter((p) => isPrinterProblem(p.status)).length;
  const people = indexById(office.people);
  const officeManager = people.get(printers[0]?.officeOwnerId ?? "");
  const itPeople = [...new Set(printers.map((p) => p.itOwnerId))].map((id) => people.get(id)).filter((p) => p !== undefined);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader
        title={`Об офисе · ${current.city}`}
        description={`${current.address}. Где принтеры и работают ли они прямо сейчас, как печатать и сканировать, кто поможет, если что-то сломалось.`}
      />

      <OfficeHistory user={user} officeId={current.id} />
      <section aria-labelledby="printers-title" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="printers-title" className="text-xl font-bold">Принтеры</h2>
          <p className="text-sm text-muted-foreground">
            {broken === 0 ? "Все работают" : `${broken} ${plural(broken, ["требует", "требуют", "требуют"])} внимания`} · печать по пропуску на любом
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {printers.map((p) => (
            <PrinterCard key={p.id} printer={p} />
          ))}
        </div>
      </section>

      <section aria-labelledby="guide-title" className="space-y-3">
        <h2 id="guide-title" className="text-xl font-bold">Как печатать и сканировать</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {PRINT_GUIDE.map((guide) => (
            <article key={guide.id} className="rounded-[1.75rem] border bg-card p-5">
              <h3 className="font-bold">{guide.title}</h3>
              <ol className="mt-3 space-y-3">
                {guide.steps.map((step, index) => (
                  <li key={step} className="flex gap-3 text-sm">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand-text" aria-hidden="true">
                      {index + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </article>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          Нет принтера в списке? Пуск → Параметры → Принтеры и сканеры → «Добавить» и путь{" "}
          <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-foreground">{PRINT_QUEUE_PATH}</code>.
        </p>
      </section>

      <section aria-labelledby="help-title" className="space-y-3">
        <h2 id="help-title" className="text-xl font-bold">Если что-то сломалось</h2>
        <p className="text-sm text-muted-foreground">
          Нажмите «Сообщить о проблеме» на карточке принтера — статус сразу увидят все, а ответственный получит уведомление.
        </p>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <HelpCard icon={<Droplets className="size-5" />} title="Бумага, тонер, расходники" people={officeManager ? [officeManager] : []} />
          <HelpCard icon={<Wrench className="size-5" />} title="Замятие, ошибка, не печатает" people={itPeople} />
        </div>
      </section>
    </div>
  );
}

function HelpCard({ icon, title, people }: { icon: ReactNode; title: string; people: PersonDto[] }) {
  return (
    <article className="rounded-[1.75rem] border bg-card p-5">
      <h3 className="flex items-center gap-2 font-bold">
        <span className="grid size-9 place-items-center rounded-xl bg-surface" aria-hidden="true">
          {icon}
        </span>
        {title}
      </h3>
      <ul className="mt-3 space-y-2">
        {people.map((p) => (
          <li key={p.id}>
            <Link href={`/people/${p.id}`} className="flex items-center gap-3 rounded-2xl p-2 hover:bg-surface">
              <PersonAvatar person={p} size="md" />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{p.fullName}</span>
                <span className="block truncate text-sm text-muted-foreground">{p.position}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </article>
  );
}
