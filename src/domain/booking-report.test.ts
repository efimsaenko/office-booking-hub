import { expect, it } from "vitest";
import { bookingReport } from "./booking-report";

it.each([
  ["confirmed", true, null, "Подтверждена", "Нет отметки"],
  ["confirmed", false, null, "Подтверждена", "Не требуется"],
  ["confirmed", true, 123, "Подтверждена", "Есть отметка"],
  ["released", true, null, "Освобождена автоматически", "Нет отметки"],
  ["cancelled", true, null, "Отменена", "Нет отметки"],
] as const)("бронь %s, подтверждение требуется %s, отметка %s", (status, requiresCheckin, checkedInAt, label, checkin) => {
  expect(bookingReport({ status, requiresCheckin, checkedInAt })).toEqual([label, checkin]);
});
