import { requestTime } from "@/server/request-time";
import type { Metadata } from "next";
import { isDateKey, todayKey } from "@/domain/time";
import { OpenBookingButton } from "@/features/booking/open-booking-button";
import { RoomTimeline } from "@/features/booking/room-timeline";
import { PageHeader } from "@/features/shell/panel";
import { getBookingsForDay } from "@/server/queries/bookings";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Переговорки" };

export default async function RoomsPage({ searchParams }: PageProps<"/rooms">) {
  const user = await requireUser();
  const params = await searchParams;
  const now = requestTime();
  const dateKey = typeof params.date === "string" && isDateKey(params.date) ? params.date : todayKey(now);
  const bookings = await getBookingsForDay(dateKey, user.id);

  return (
    <div className="mx-auto max-w-[1500px]">
      <PageHeader
        title="Переговорки"
        description="Все переговорки выбранного офиса на одной шкале. Нажмите на встречу — увидите, что это за встреча и кто идёт."
        actions={<OpenBookingButton size="lg" />}
      />
      <RoomTimeline dateKey={dateKey} bookings={bookings} now={now} />
    </div>
  );
}
