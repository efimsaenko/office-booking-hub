import { NextResponse } from "next/server";
import { getMailById } from "@/server/queries/mail";
import { getCurrentUser, isAdmin } from "@/server/session";

export const dynamic = "force-dynamic";

/** Вложение письма (invite.ics): открыть — и встреча окажется в календаре. */
export async function GET(_request: Request, { params }: RouteContext<"/api/mail/[id]/ics">) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Требуется вход" }, { status: 401 });
  const { id } = await params;
  const mail = await getMailById(id);
  if (!mail || !mail.ics || (mail.toEmail !== user.email && !isAdmin(user))) {
    return NextResponse.json({ error: "Письмо не найдено" }, { status: 404 });
  }
  return new NextResponse(mail.ics, {
    headers: {
      "Content-Type": `text/calendar; charset=utf-8; method=${mail.method ?? "REQUEST"}`,
      "Content-Disposition": 'attachment; filename="invite.ics"',
      "Cache-Control": "no-store",
    },
  });
}
