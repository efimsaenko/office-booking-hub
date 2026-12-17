import type { Metadata } from "next";
import type { ContactRole } from "@/domain/catalog";
import { ContactsDirectory } from "@/features/directory/contacts-directory";
import { PageHeader } from "@/features/shell/panel";
import { getContactsForDepartment } from "@/server/queries/directory";
import { getTopics } from "@/server/queries/office";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "К кому обратиться" };

export default async function ContactsPage({ searchParams }: PageProps<"/contacts">) {
  const user = await requireUser();
  const params = await searchParams;
  const [topics, contacts] = await Promise.all([getTopics(), getContactsForDepartment(user.departmentId)]);
  const assignments = Object.fromEntries(contacts.map((c) => [c.role, c.employeeId])) as Partial<Record<ContactRole, string>>;

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="К кому обратиться"
        description="Кто ваш HR, кто чинит ноутбук и кто считает зарплату — с записью на удобное время в пару кликов."
      />
      <ContactsDirectory
        topics={topics}
        assignments={assignments}
        focusTopicId={typeof params.topic === "string" ? params.topic : null}
      />
    </div>
  );
}
