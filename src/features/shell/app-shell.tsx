import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { APP_ROLES } from "@/domain/catalog";
import type { PersonDto } from "@/lib/types";
import { PersonAvatar } from "@/features/directory/person-avatar";
import type { NotificationItem } from "./notifications-bell";
import { OfficeInfo, TripBanner } from "./office-info";
import { SidebarNav } from "./sidebar-nav";
import { Topbar } from "./topbar";

type Props = {
  user: PersonDto;
  departmentName: string;
  notifications: NotificationItem[];
  unread: number;
  unreadMail: number;
  children: ReactNode;
};

export function AppShell({ user, departmentName, notifications, unread, unreadMail, children }: Props) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] print:block">
      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r bg-sidebar px-4 py-5 lg:flex print:!hidden">
        <Link href="/" className="mb-8 px-2" aria-label="Office Booking Hub — на главную">
          <Logo />
        </Link>
        <SidebarNav showAdmin={user.appRole !== "employee"} badges={{ "/mail": unreadMail }} />
        <div className="mt-auto space-y-3 pt-6">
          <OfficeInfo />
          <Link href={`/people/${user.id}`} className="flex items-center gap-3 rounded-2xl p-2 hover:bg-surface">
            <PersonAvatar person={user} size="md" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{user.fullName}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {departmentName} · {APP_ROLES[user.appRole]}
              </span>
            </span>
          </Link>
        </div>
      </aside>
      <div className="flex min-w-0 flex-col">
        <div className="contents print:hidden">
          <Topbar notifications={notifications} unread={unread} unreadMail={unreadMail} />
          <TripBanner />
        </div>
        <main id="main" className="flex-1 px-4 py-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
