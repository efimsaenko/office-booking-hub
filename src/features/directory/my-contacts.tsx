import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { CONTACT_ROLES, type ContactRole } from "@/domain/catalog";
import type { PersonDto } from "@/lib/types";
import { PersonAvatar } from "./person-avatar";

const ROLE_ORDER: ContactRole[] = ["hrbp", "it", "payroll", "office", "lawyer", "security", "compliance", "recruiter"];

/** «Мои контакты»: кто именно мой HR, IT, бухгалтер — с переходом к записи. */
export function MyContacts({
  contacts,
  manager,
  limit,
}: {
  contacts: { role: ContactRole; person: PersonDto }[];
  manager?: PersonDto | null;
  limit?: number;
}) {
  const sorted = [...contacts].sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role)).slice(0, limit);
  return (
    <ul className="space-y-1">
      {manager && (
        <ContactRow href={`/people/${manager.id}`} person={manager} role="Мой руководитель" hint={manager.position} />
      )}
      {sorted.map(({ role, person }) => (
        <ContactRow
          key={role}
          href={`/people/${person.id}#book`}
          person={person}
          role={CONTACT_ROLES[role].short}
          hint={CONTACT_ROLES[role].hint}
        />
      ))}
    </ul>
  );
}

function ContactRow({ href, person, role, hint }: { href: string; person: PersonDto; role: string; hint: string }) {
  return (
    <li>
      <Link href={href} className="group flex items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-surface">
        <PersonAvatar person={person} size="md" />
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold text-brand-text">{role}</span>
          <span className="block truncate font-semibold">{person.fullName}</span>
          <span className="block truncate text-xs text-muted-foreground">{hint}</span>
        </span>
        <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      </Link>
    </li>
  );
}
