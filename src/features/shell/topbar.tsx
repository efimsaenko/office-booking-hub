"use client";

import { HeartHandshake, LogOut, Menu, MonitorSmartphone, Moon, Plus, Search, Sun, UserRound, UsersRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { parseThemeMode, readThemeMode, setThemeMode, type ThemeMode } from "@/lib/theme";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Logo } from "@/components/brand/logo";
import { APP_ROLES } from "@/domain/catalog";
import { logoutAction } from "@/server/actions/session-actions";
import { useBookingUi } from "@/features/booking/booking-provider";
import { PersonAvatar } from "@/features/directory/person-avatar";
import { CitySwitcher } from "./city-switcher";
import { CommandPalette } from "./command-palette";
import { NotificationsBell, type NotificationItem } from "./notifications-bell";
import { useOffice } from "./office-context";
import { SidebarNav } from "./sidebar-nav";

const THEMES: { mode: ThemeMode; label: string; icon: typeof Sun }[] = [
  { mode: "light", label: "Светлая", icon: Sun },
  { mode: "dark", label: "Тёмная", icon: Moon },
  { mode: "system", label: "Как в системе", icon: MonitorSmartphone },
];

/** Тема оформления: меню открывается только в браузере, поэтому cookie читаем сразу при монтировании. */
function ThemeChoice() {
  const [mode, setMode] = useState<ThemeMode>(() => readThemeMode());
  return (
    <>
      <DropdownMenuLabel className="text-xs font-semibold text-muted-foreground">Тема</DropdownMenuLabel>
      <DropdownMenuRadioGroup
        value={mode}
        onValueChange={(value) => {
          const next = parseThemeMode(value);
          setMode(next);
          setThemeMode(next);
        }}
      >
        {THEMES.map(({ mode: value, label, icon: Icon }) => (
          <DropdownMenuRadioItem key={value} value={value} onSelect={(e) => e.preventDefault()}>
            <Icon /> {label}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  );
}

export function Topbar({
  notifications,
  unread,
  unreadMail,
}: {
  notifications: NotificationItem[];
  unread: number;
  unreadMail: number;
}) {
  const { me, departmentsById, myHr } = useOffice();
  const { openBooking } = useBookingUi();
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const showAdmin = me.appRole !== "employee";

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur-md sm:gap-3 sm:px-4 lg:px-8">
      <Button variant="ghost" size="icon-lg" className="lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Меню">
        <Menu className="size-5" />
      </Button>
      <Link href="/" className="hidden sm:inline lg:hidden" aria-label="На главную">
        <Logo compact />
      </Link>

      <button
        type="button"
        onClick={() => setPaletteOpen(true)}
        className="hidden h-10 min-w-0 max-w-md flex-1 items-center gap-2.5 rounded-full border bg-surface px-4 text-sm text-muted-foreground transition-colors hover:border-foreground/20 sm:flex"
      >
        <Search className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-left">Человек, переговорка или вопрос…</span>
        <kbd className="rounded-md border bg-card px-1.5 py-0.5 font-mono text-[11px] font-semibold">Ctrl K</kbd>
      </button>
      <Button variant="ghost" size="icon-lg" className="sm:hidden" onClick={() => setPaletteOpen(true)} aria-label="Поиск">
        <Search className="size-5" />
      </Button>

      <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
        <CitySwitcher />
        <Button size="lg" className="px-4" onClick={() => openBooking()} aria-label="Забронировать">
          <Plus /> <span className="hidden sm:inline">Забронировать</span>
        </Button>
        <NotificationsBell items={notifications} unread={unread} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className="rounded-full ring-offset-2 focus-visible:ring-2 focus-visible:ring-ring">
              <span aria-hidden="true">
                <PersonAvatar person={me} size="md" />
              </span>
              <span className="sr-only">Профиль: {me.fullName}</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel className="space-y-0.5">
              <p className="font-semibold">{me.fullName}</p>
              <p className="text-xs font-normal text-muted-foreground">
                {me.position} · {departmentsById.get(me.departmentId)?.shortName}
              </p>
              <p className="text-xs font-normal text-brand-text">{APP_ROLES[me.appRole]}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href={`/people/${me.id}`}>
                <UserRound /> Мой профиль
              </Link>
            </DropdownMenuItem>
            {myHr && (
              <DropdownMenuItem asChild>
                <Link href={`/map?focus=person:${myHr.id}`}>
                  <HeartHandshake /> Где мой HR — {myHr.fullName.split(" ")[0]}
                </Link>
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <ThemeChoice />
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/login">
                <UsersRound /> Сменить пользователя (демо)
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => logoutAction()}>
              <LogOut /> Выйти
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="w-72 p-4">
          <SheetHeader className="p-0 pb-4">
            <SheetTitle>
              <Logo />
            </SheetTitle>
          </SheetHeader>
          <SidebarNav showAdmin={showAdmin} badges={{ "/mail": unreadMail }} onNavigate={() => setMenuOpen(false)} />
        </SheetContent>
      </Sheet>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </header>
  );
}
