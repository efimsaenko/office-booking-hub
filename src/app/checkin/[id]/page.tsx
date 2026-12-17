import { requestTime } from "@/server/request-time";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { canCheckIn } from "@/domain/booking-rules";
import { meetingType } from "@/domain/catalog";
import { formatDayLong, formatRange } from "@/domain/time";
import { CheckinButton } from "@/features/kiosk/checkin-button";
import { getBookingById } from "@/server/queries/bookings";
import { getOfficeData } from "@/server/queries/office";
import { getCurrentUser } from "@/server/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Отметка о приходе" };

/** Сюда ведёт QR-код с экрана у двери: отметиться с телефона за пару секунд. */
export default async function CheckinPage({ params }: PageProps<"/checkin/[id]">) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/checkin/${id}`)}`);
  const booking = await getBookingById(id);
  if (!booking) notFound();
  const office = await getOfficeData();
  const room = office.rooms.find((r) => r.id === booking.roomId);
  const organizer = office.people.find((p) => p.id === booking.organizerId);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-8 px-5 py-8">
      <Logo />
      <section className="rounded-[2rem] bg-surface p-6">
        <p className="text-sm font-semibold text-muted-foreground">{meetingType(booking.typeId).label}</p>
        <h1 className="mt-1 text-3xl font-bold">{booking.title}</h1>
        <p className="mt-3 text-foreground/80 first-letter:uppercase">
          {formatDayLong(booking.start)}, {formatRange(booking.start, booking.end)}
        </p>
        {room && <p className="text-foreground/80">«{room.name}», {room.floorLevel} этаж</p>}
        {organizer && <p className="mt-1 text-sm text-muted-foreground">Организатор: {organizer.fullName}</p>}
      </section>
      {booking.status === "confirmed" ? (
        // кнопка остаётся на месте и после отметки: обновление страницы с сервера не съедает сообщение об успехе
        <CheckinButton bookingId={booking.id} available={canCheckIn(booking, requestTime())} checkedInAt={booking.checkedInAt} />
      ) : (
        <p className="text-center text-muted-foreground">Встреча отменена или освобождена</p>
      )}
    </main>
  );
}
