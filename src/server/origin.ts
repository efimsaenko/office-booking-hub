import "server-only";
import { headers } from "next/headers";

const HOST_RE = /^[a-z0-9.\-:[\]]+$/i;

/**
 * Публичный адрес хаба для ссылок в письмах, QR-кодах и подписке на календарь.
 * HUB_PUBLIC_URL задаётся при развёртывании; иначе берём Host запроса (проверенный).
 */
export async function publicOrigin(): Promise<string> {
  const configured = process.env.HUB_PUBLIC_URL;
  if (configured && /^https?:\/\/[^\s]+$/.test(configured)) return configured.replace(/\/$/, "");
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
    const proto = h.get("x-forwarded-proto") === "https" ? "https" : "http";
    return HOST_RE.test(host) ? `${proto}://${host}` : "http://localhost:3000";
  } catch {
    return "http://localhost:3000";
  }
}

/** Почтовый ящик переговорки: приглашение на этот адрес из Outlook бронирует комнату. */
export const ROOM_MAIL_DOMAIN = "rooms.example.invalid";

export function roomMailbox(roomId: string): string {
  return `${roomId}@${ROOM_MAIL_DOMAIN}`;
}
