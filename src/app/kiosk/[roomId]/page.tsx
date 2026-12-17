import { requestTime } from "@/server/request-time";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { canCheckIn } from "@/domain/booking-rules";
import { roomStatus } from "@/domain/rooms";
import { todayKey } from "@/domain/time";
import { KioskScreen } from "@/features/kiosk/kiosk-screen";
import { getBookingsForDay } from "@/server/queries/bookings";
import { getOfficeData } from "@/server/queries/office";
import { getCurrentUser } from "@/server/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Экран переговорки" };

const HOST_RE = /^[a-z0-9.\-:[\]]+$/i;

/** Публичный URL для QR: с телефона в той же сети. Заголовок Host проверяем, чтобы не вставить в QR мусор. */
async function publicOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") === "https" ? "https" : "http";
  return HOST_RE.test(host) ? `${proto}://${host}` : "http://localhost:3000";
}

export default async function KioskPage({ params }: PageProps<"/kiosk/[roomId]">) {
  const { roomId } = await params;
  const office = await getOfficeData();
  const room = office.rooms.find((r) => r.id === roomId);
  if (!room) notFound();

  const now = requestTime();
  const [dayBookings, user] = await Promise.all([getBookingsForDay(todayKey(now), null), getCurrentUser()]);
  const bookings = dayBookings.filter((b) => b.roomId === roomId);
  const status = roomStatus(bookings, now);
  const candidates = [status.current, status.next].filter((b) => b !== null);
  const checkinTarget = candidates.find((b) => b.requiresCheckin && canCheckIn(b, now)) ?? null;
  const qrDataUri = checkinTarget
    ? await QRCode.toDataURL(`${await publicOrigin()}/checkin/${checkinTarget.id}`, { margin: 1, width: 256 })
    : null;
  const names = Object.fromEntries(office.people.map((p) => [p.id, p.fullName]));

  return (
    <div className="dark min-h-dvh bg-background text-foreground">
      <KioskScreen
        room={room}
        bookings={bookings}
        status={status}
        names={names}
        qrDataUri={qrDataUri}
        checkinTarget={checkinTarget}
        now={now}
        isSignedIn={Boolean(user)}
      />
    </div>
  );
}
