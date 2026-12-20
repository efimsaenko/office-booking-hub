import type { BookingStatus } from "./booking-rules";

const labels = {
  confirmed: "Подтверждена",
  released: "Освобождена автоматически",
  cancelled: "Отменена",
} satisfies Record<BookingStatus, string>;

// Одна отметка у комнаты не подтверждает присутствие каждого приглашённого.
export function bookingReport(row: {
  status: BookingStatus;
  checkedInAt: number | null;
  requiresCheckin: boolean;
}): [string, string] {
  const checkin = row.checkedInAt !== null ? "Есть отметка"
    : row.requiresCheckin ? "Нет отметки" : "Не требуется";
  return [labels[row.status], checkin];
}
