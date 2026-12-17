import { NextResponse } from "next/server";
import { getRoomStatuses } from "@/server/queries/bookings";
import { getCurrentUser } from "@/server/session";

export const dynamic = "force-dynamic";

/** Живой статус переговорок для карты и киоска (опрос раз в 30 секунд). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Требуется вход" }, { status: 401 });
  const statuses = await getRoomStatuses(Date.now());
  return NextResponse.json(statuses, { headers: { "Cache-Control": "no-store" } });
}
