"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { isActive, NAV_ITEMS } from "./nav-items";


export function SidebarNav({
  showAdmin,
  badges = {},
  onNavigate,
}: {
  showAdmin: boolean;
  badges?: Record<string, number>;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label="Основная навигация">
      <ul className="space-y-0.5">
        {NAV_ITEMS.filter((item) => showAdmin || !item.adminOnly).map((item) => {
          const active = isActive(pathname, item.href);
          const badge = badges[item.href] ?? 0;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition-colors",
                  "before:absolute before:top-2 before:bottom-2 before:left-0 before:w-1 before:rounded-full before:transition-colors",
                  active
                    ? "font-semibold text-brand-text before:bg-brand"
                    : "font-medium text-foreground/75 before:bg-transparent hover:bg-surface hover:text-foreground",
                )}
              >
                <item.icon className={cn("size-5", active ? "text-brand" : "text-muted-foreground")} aria-hidden="true" />
                {item.label}
                {badge > 0 && (
                  <span className="ml-auto rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-foreground" aria-label={`${badge} новых`}>
                    {badge}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
