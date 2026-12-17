import { requestTime } from "@/server/request-time";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { DESK_STATUS_LABEL } from "@/domain/desks";
import { minutesOfDay, formatDayLong, formatTime, todayKey, weekdayOf } from "@/domain/time";
import { DeskCheckinButton } from "@/features/office/desk-checkin";
import { getDeskBookings } from "@/server/queries/desks";
import { getOfficeData } from "@/server/queries/office";
import { getCurrentUser } from "@/server/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Рабочее место" };

/** Сюда ведёт QR на столе: чья бронь сегодня, отметиться «Я на месте» или занять свободное место. */
export default async function DeskPage({ params }: PageProps<"/desk/[deskId]">) {
  const { deskId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/desk/${deskId}`)}`);
  const office = await getOfficeData();
  const desk = office.desks.find((d) => d.id === deskId && d.isActive);
  if (!desk) notFound();
  const now = requestTime();
  const today = todayKey(now);
  const booking = (await getDeskBookings(today)).find((b) => b.deskId === desk.id && b.startMin <= minutesOfDay(now) && b.endMin > minutesOfDay(now));
  const owner = booking ? office.people.find((p) => p.id === booking.employeeId) : undefined;
  const isMine = booking?.employeeId === user.id;
  const weekend = weekdayOf(today) > 5;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-8 px-5 py-8">
      <Logo />
      <section className="rounded-[2rem] bg-surface p-6">
        <p className="text-sm font-semibold text-muted-foreground">
          {desk.zone} · {desk.floorLevel} этаж
        </p>
        <h1 className="mt-1 text-3xl font-bold">Место {desk.label}</h1>
        <p className="mt-3 text-foreground/80 first-letter:uppercase">{formatDayLong(now)}</p>
        <p className="mt-1 text-sm text-muted-foreground">{desk.features.join(" · ")}</p>
        {booking && (
          <p className="mt-3 rounded-2xl bg-card px-3 py-2 text-sm font-semibold">
            {isMine ? "Ваша бронь" : `Занято: ${owner?.fullName ?? "коллега"}`} · {DESK_STATUS_LABEL[booking.status].toLowerCase()}
            {booking.checkedInAt ? ` с ${formatTime(booking.checkedInAt)}` : ""}
          </p>
        )}
      </section>

      {weekend ? (
        <p className="text-center text-muted-foreground">В выходные места не бронируются — приходите в будни.</p>
      ) : isMine && booking?.status === "checked_in" ? (
        <p className="text-center text-lg font-semibold" role="status">
          Вы отметились — место ваше до конца дня.
        </p>
      ) : isMine ? (
        <DeskCheckinButton deskId={desk.id} label="Я на месте" />
      ) : booking ? (
        <p className="text-center text-muted-foreground">Это место сегодня занято. Свободные места — в разделе «Рабочие места».</p>
      ) : (
        <div className="space-y-3">
          <p className="text-center text-muted-foreground">Место свободно сегодня. Займите его — до конца дня оно будет за вами.</p>
          <DeskCheckinButton deskId={desk.id} label="Занять до конца дня" />
        </div>
      )}

      <Link href="/desks" className="text-center text-sm font-semibold text-brand-text hover:underline">
        Все места и мои брони
      </Link>
    </main>
  );
}
