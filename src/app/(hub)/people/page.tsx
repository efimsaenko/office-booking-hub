import type { Metadata } from "next";
import { PeopleDirectory } from "@/features/directory/people-directory";
import { PageHeader } from "@/features/shell/panel";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Люди и отделы" };

export default async function PeoplePage() {
  await requireUser();
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Люди и отделы"
        description="Кто чем занимается в Демо: 14 отделов на трёх этажах. У каждого — описание, руководитель и планерки."
      />
      <PeopleDirectory />
    </div>
  );
}
