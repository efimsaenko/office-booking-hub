"use client";

import { MapPin, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { normalizeSearch } from "@/domain/text";
import { readableShade } from "@/lib/color";
import { cn } from "@/lib/utils";
import { useOffice } from "@/features/shell/office-context";
import { AvatarStack, PersonAvatar } from "./person-avatar";

export function PeopleDirectory() {
  const { departments: allDepartments, people: allPeople, peopleById, floorsById, departmentsById, offices, activeOffice, officeOf } =
    useOffice();
  const [query, setQuery] = useState("");
  const [departmentId, setDepartmentId] = useState("all");
  const [officeId, setOfficeId] = useState<string>(activeOffice.id);
  const departments = allDepartments.filter((d) => officeId === "all" || officeOf(d.floorId) === officeId);
  const people = allPeople.filter((p) => officeId === "all" || officeOf(p.floorId) === officeId);

  const filtered = useMemo(() => {
    const q = normalizeSearch(query);
    return people.filter(
      (p) =>
        (departmentId === "all" || p.departmentId === departmentId) &&
        (!q || normalizeSearch(`${p.fullName} ${p.position} ${departmentsById.get(p.departmentId)?.name ?? ""}`).includes(q)),
    );
  }, [people, query, departmentId, departmentsById]);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Город">
        {[{ id: "all", city: "Все города" }, ...offices].map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={officeId === o.id}
            onClick={() => {
              setOfficeId(o.id);
              setDepartmentId("all");
            }}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-semibold transition-colors",
              officeId === o.id ? "bg-foreground text-background" : "bg-surface text-muted-foreground hover:text-foreground",
            )}
          >
            {o.city}
          </button>
        ))}
      </div>
      <section aria-labelledby="departments-heading">
        <h2 id="departments-heading" className="mb-4 text-xl font-bold">Отделы</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {departments.map((d) => {
            const members = people.filter((p) => p.departmentId === d.id);
            const head = d.headId ? peopleById.get(d.headId) : null;
            return (
              <Link
                key={d.id}
                href={`/departments/${d.id}`}
                className="group flex flex-col rounded-3xl border bg-card p-4 transition-all hover:-translate-y-0.5 hover:shadow-md"
              >
                <span className="h-1.5 w-10 rounded-full" style={{ backgroundColor: d.color }} />
                <span className="mt-3 font-bold group-hover:text-brand-text">{d.name}</span>
                <span className="mt-1 line-clamp-2 text-sm text-muted-foreground">{d.description}</span>
                <span className="mt-auto flex items-center justify-between pt-4 text-xs text-muted-foreground">
                  <AvatarStack people={members} max={4} />
                  <span>{floorsById.get(d.floorId)?.name} · {members.length} чел.</span>
                </span>
                {head && <span className="mt-2 text-xs text-muted-foreground">Руководитель: {head.fullName}</span>}
              </Link>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="people-heading">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <h2 id="people-heading" className="text-xl font-bold">Сотрудники · {filtered.length}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="h-11 rounded-full border bg-card px-4 text-sm"
              aria-label="Отдел"
            >
              <option value="all">Все отделы</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <div className="relative w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Имя или должность"
                className="h-11 w-full rounded-full border bg-card pr-4 pl-10 text-sm outline-none focus:border-brand"
                aria-label="Поиск сотрудника"
              />
            </div>
          </div>
        </div>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((p) => (
            <li key={p.id} className="flex items-center gap-3 rounded-2xl border bg-card p-3">
              <Link href={`/people/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                <PersonAvatar person={p} size="md" />
                <span className="min-w-0">
                  <span className="block truncate font-semibold hover:underline">{p.fullName}</span>
                  <span className="block truncate text-xs text-muted-foreground">{p.position}</span>
                  <span className={cn("block truncate text-xs font-medium")} style={{ color: readableShade(departmentsById.get(p.departmentId)?.color ?? "#6b6c70") }}>
                    {departmentsById.get(p.departmentId)?.shortName}
                  </span>
                </span>
              </Link>
              <Link href={`/map?focus=person:${p.id}`} className="rounded-full p-2 text-muted-foreground hover:bg-surface hover:text-foreground" aria-label={`${p.fullName} на карте`}>
                <MapPin className="size-4" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
