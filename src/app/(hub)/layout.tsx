import { requestTime } from "@/server/request-time";
import { db } from "@/db/client";
import { officeRequests } from "@/db/schema";
import { and,eq,gt } from "drizzle-orm";
import { redirect } from "next/navigation";
import { BookingProvider, type DurationTips } from "@/features/booking/booking-provider";
import { AppShell } from "@/features/shell/app-shell";
import { OfficeProvider } from "@/features/shell/office-context";
import { countUnread, getContactsForDepartment, getNotifications } from "@/server/queries/directory";
import { getFeedbackSummary } from "@/server/queries/feedback";
import { countUnreadMail } from "@/server/queries/mail";
import { getOfficeData, getOfficeScope, getTopics } from "@/server/queries/office";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function HubLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const [joins,office, topics, notifications, unread, scope, unreadMail, myContacts, feedback] = await Promise.all([
    db.select({resource:officeRequests.resource,status:officeRequests.status}).from(officeRequests).where(and(eq(officeRequests.kind,"join"),eq(officeRequests.author,user.id),gt(officeRequests.end,requestTime()))),
    getOfficeData(),
    getTopics(),
    getNotifications(user.id),
    countUnread(user.id),
    getOfficeScope(user.floorId),
    countUnreadMail(user.email),
    getContactsForDepartment(user.departmentId),
    getFeedbackSummary(),
  ]);
  const durationTips: DurationTips = Object.fromEntries(
    feedback.flatMap((f) => (f.tip && f.suggestedMin ? [[f.typeId, { suggestedMin: f.suggestedMin, tip: f.tip }]] : [])),
  );
  const me = office.people.find((p) => p.id === user.id);
  if (!me) redirect("/login");
  const department = office.departments.find((d) => d.id === user.departmentId);

  return (
    <OfficeProvider
      joins={joins}
      office={office}
      meId={user.id}
      topics={topics}
      activeOfficeId={scope.activeOfficeId}
      homeOfficeId={scope.homeOfficeId}
      myContacts={myContacts}
    >
      <BookingProvider durationTips={durationTips}>
        <AppShell
          user={me}
          departmentName={department?.shortName ?? ""}
          notifications={notifications}
          unread={unread}
          unreadMail={unreadMail}
        >
          {children}
        </AppShell>
      </BookingProvider>
    </OfficeProvider>
  );
}
