"use client";

import { CalendarPlus, Clock, Mail, MapPin, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { CONTACT_ROLES, SERVICE_CATEGORIES, type ContactRole } from "@/domain/catalog";
import { normalizeSearch } from "@/domain/text";
import type { PersonDto, TopicDto } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useOffice } from "@/features/shell/office-context";
import { PersonAvatar } from "./person-avatar";

const ROLE_ORDER: ContactRole[] = ["hrbp", "it", "payroll", "office", "lawyer", "security", "compliance", "recruiter"];

type Props = {
  topics: TopicDto[];
  assignments: Partial<Record<ContactRole, string>>;
  focusTopicId: string | null;
};

export function ContactsDirectory({ topics, assignments, focusTopicId }: Props) {
  const { peopleById, me, departmentsById, isTrip, activeOffice, officePeople } = useOffice();
  const localHelpers = isTrip ? officePeople.filter((p) => p.roles.includes("office") || p.roles.includes("it")) : [];
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("all");
  const myDept = departmentsById.get(me.departmentId);

  useEffect(() => {
    if (!focusTopicId) return;
    document.getElementById(`topic-${focusTopicId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focusTopicId]);

  const filtered = useMemo(() => {
    const q = normalizeSearch(query);
    return topics.filter(
      (t) =>
        (category === "all" || t.category === category) &&
        (!q || normalizeSearch(`${t.title} ${t.description} ${t.keywords.join(" ")} ${t.category}`).includes(q)),
    );
  }, [topics, query, category]);

  const contactFor = (role: ContactRole): PersonDto | undefined => {
    const id = assignments[role];
    return id ? peopleById.get(id) : undefined;
  };

  return (
    <div className="space-y-8">
      {localHelpers.length > 0 && (
        <section aria-labelledby="trip-people" className="rounded-[1.75rem] border border-soon/40 bg-soon/10 p-5">
          <h2 id="trip-people" className="text-xl font-bold">В командировке: офис {activeOffice.city}</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Гостевое место, пропуск, Wi-Fi и техника — к местным коллегам. Остальные вопросы — к вашим людям ниже.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {localHelpers.map((person) => (
              <div key={person.id} className="flex items-center gap-3 rounded-2xl bg-card p-3">
                <PersonAvatar person={person} size="md" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{person.fullName}</span>
                  <span className="block truncate text-xs text-muted-foreground">{person.position}</span>
                </span>
                <Button size="sm" asChild>
                  <Link href={`/people/${person.id}#book`}>Записаться</Link>
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}
      <section aria-labelledby="my-people">
        <h2 id="my-people" className="mb-1 text-xl font-bold">Ваши люди</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Закреплены за отделом «{myDept?.shortName}». Если сменится отдел — список обновится сам.
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {ROLE_ORDER.map((role) => {
            const person = contactFor(role);
            if (!person || person.id === me.id) return null;
            return (
              <article key={role} className="flex flex-col rounded-3xl border bg-card p-4">
                <p className="text-xs font-bold text-brand-text uppercase">{CONTACT_ROLES[role].label}</p>
                <Link href={`/people/${person.id}`} className="mt-3 flex items-center gap-3">
                  <PersonAvatar person={person} size="md" />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold hover:underline">{person.fullName}</span>
                    <span className="block truncate text-xs text-muted-foreground">{person.position}</span>
                  </span>
                </Link>
                <p className="mt-3 text-sm text-muted-foreground">{CONTACT_ROLES[role].hint}</p>
                <div className="mt-auto flex gap-1.5 pt-4">
                  <Button size="sm" asChild>
                    <Link href={`/people/${person.id}#book`}><CalendarPlus /> Записаться</Link>
                  </Button>
                  <Button size="icon-sm" variant="outline" asChild aria-label="Где сидит">
                    <Link href={`/map?focus=person:${person.id}`}><MapPin /></Link>
                  </Button>
                  <Button size="icon-sm" variant="outline" asChild aria-label="Написать письмо">
                    <a href={`mailto:${person.email}`}><Mail /></a>
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="topics">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="topics" className="text-xl font-bold">С чем можно прийти</h2>
            <p className="text-sm text-muted-foreground">Найдите вопрос — покажем, кто отвечает именно за ваш отдел</p>
          </div>
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Например: отпуск, VPN, справка, пропуск"
              className="h-11 w-full rounded-full border bg-card pr-4 pl-10 text-sm outline-none focus:border-brand"
              aria-label="Поиск вопроса"
            />
          </div>
        </div>
        <div className="mb-4 flex flex-wrap gap-1.5">
          {["all", ...SERVICE_CATEGORIES].map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
              className={cn(
                "rounded-full px-3 py-1.5 text-sm font-semibold transition-colors",
                category === c ? "bg-foreground text-background" : "bg-surface text-muted-foreground hover:text-foreground",
              )}
            >
              {c === "all" ? "Все" : c}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <p className="rounded-3xl bg-surface p-8 text-center text-muted-foreground">
            Такого вопроса нет в каталоге. Напишите своему HR — подскажет, к кому идти.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((topic) => {
              const person = contactFor(topic.role);
              const focused = topic.id === focusTopicId;
              return (
                <article
                  key={topic.id}
                  id={`topic-${topic.id}`}
                  className={cn(
                    "flex scroll-mt-24 flex-col rounded-3xl border bg-card p-5 transition-shadow",
                    focused && "border-brand ring-4 ring-brand/15",
                  )}
                >
                  <span className="w-fit rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">{topic.category}</span>
                  <h3 className="mt-3 text-lg font-bold">{topic.title}</h3>
                  <p className="mt-1 text-sm text-foreground/75">{topic.description}</p>
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Clock className="size-3.5" /> {topic.sla}
                  </p>
                  {person && (
                    <div className="mt-auto pt-4">
                      <div className="flex items-center gap-2.5 rounded-2xl bg-surface p-2.5">
                        <PersonAvatar person={person} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[11px] font-semibold text-muted-foreground">Для вас отвечает</span>
                          <span className="block truncate text-sm font-semibold">{person.fullName}</span>
                        </span>
                        {topic.canBook && person.id !== me.id ? (
                          <Button size="sm" asChild>
                            <Link href={`/people/${person.id}?topic=${topic.id}#book`}>Записаться</Link>
                          </Button>
                        ) : (
                          <Button size="sm" variant="outline" asChild>
                            <a href={`mailto:${person.email}?subject=${encodeURIComponent(topic.title)}`}>Написать</a>
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
