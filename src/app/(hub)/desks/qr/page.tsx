import type { Metadata } from "next";
import QRCode from "qrcode";
import { PrintButton } from "@/features/office/print-button";
import { PageHeader } from "@/features/shell/panel";
import { publicOrigin } from "@/server/origin";
import { getOfficeData, getOfficeScope } from "@/server/queries/office";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "QR-коды мест" };

/** Лист QR-кодов для печати: на каждый стол — свой код со ссылкой на бронь этого места. */
export default async function DeskQrPage() {
  const user = await requireUser();
  const [office, scope, origin] = await Promise.all([getOfficeData(), getOfficeScope(user.floorId), publicOrigin()]);
  const desks = office.desks.filter((d) => d.officeId === scope.activeOfficeId && d.isActive);
  const cards = await Promise.all(
    desks.map(async (desk) => {
      const url = `${origin}/desk/${desk.id}`;
      const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
      return { desk, url, src: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}` };
    }),
  );

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        title="QR-коды мест"
        description="Распечатайте и наклейте на столы. По коду сотрудник видит бронь места, отмечается «Я на месте» или занимает свободное место на сегодня."
        actions={<PrintButton />}
      />
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 print:grid-cols-3 print:gap-3">
        {cards.map(({ desk, url, src }) => (
          <li
            key={desk.id}
            id={`qr-${desk.id}`}
            className="scroll-mt-24 break-inside-avoid rounded-[1.5rem] border bg-white p-4 text-center text-[#1f2937] target:ring-4 target:ring-primary"
          >
            <p className="text-[11px] font-semibold tracking-wide text-[#4b5563] uppercase">Office Booking Hub · место</p>
            <p className="text-3xl font-bold tabular">{desk.label}</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- QR собран на сервере в data:URI, оптимизация изображений не нужна */}
            <img src={src} alt={`QR-код места ${desk.label}: ${url}`} width={160} height={160} className="mx-auto my-2 size-40" />
            <p className="text-xs text-[#4b5563]">
              {desk.zone}, {desk.floorLevel} этаж
            </p>
            <p className="mt-1 text-[11px] text-[#4b5563]">Наведите камеру телефона: бронь, «Я на месте» или занять место</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
