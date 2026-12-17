import {
  Activity,
  Armchair,
  BarChart3,
  Building2,
  CalendarCheck2,
  CalendarDays,
  CalendarRange,
  LayoutDashboard,
  LifeBuoy,
  Mail,
  Map,
  Users,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Сегодня", icon: LayoutDashboard },
  { href: "/map", label: "Карта офиса", icon: Map },
  { href: "/rooms", label: "Переговорки", icon: CalendarRange },
  { href: "/calendar", label: "Календарь", icon: CalendarDays },
  { href: "/activities", label: "Все активности", icon: Activity },
  { href: "/contacts", label: "К кому обратиться", icon: LifeBuoy },
  { href: "/desks", label: "Рабочие места", icon: Armchair },
  { href: "/office", label: "Об офисе", icon: Building2 },
  { href: "/people", label: "Люди и отделы", icon: Users },
  { href: "/my", label: "Мои встречи", icon: CalendarCheck2 },
  { href: "/mail", label: "Почта", icon: Mail },
  { href: "/admin", label: "Аналитика офиса", icon: BarChart3, adminOnly: true },
];

export function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
