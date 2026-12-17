/* Принтеры офиса: где стоят, работают ли прямо сейчас и как ими пользоваться.
   Статус «живой»: любой сотрудник сообщает о проблеме, ответственный получает уведомление. */

export const PRINTER_STATUSES = {
  ok: { label: "Работает", tone: "free" },
  no_paper: { label: "Нет бумаги", tone: "soon" },
  low_toner: { label: "Заканчивается тонер", tone: "soon" },
  jam: { label: "Замятие бумаги", tone: "busy" },
  offline: { label: "Не печатает", tone: "busy" },
} as const;

export type PrinterStatus = keyof typeof PRINTER_STATUSES;
export const PRINTER_ISSUES = ["no_paper", "low_toner", "jam", "offline"] as const satisfies readonly PrinterStatus[];
export type PrinterIssue = (typeof PRINTER_ISSUES)[number];

/** Кто чинит: расходники — офис-менеджер, железо и сеть — IT-поддержка. */
export function issueOwnerRole(status: PrinterStatus): "office" | "it" | null {
  if (status === "no_paper" || status === "low_toner") return "office";
  if (status === "jam" || status === "offline") return "it";
  return null;
}

export function isPrinterProblem(status: PrinterStatus): boolean {
  return status !== "ok";
}

export interface PrintGuide {
  id: "print" | "scan" | "copy";
  title: string;
  steps: string[];
}

/** Печать по пропуску (Follow-Me): документ ждёт на сервере и выходит на том принтере, к которому приложили пропуск. */
export const PRINT_GUIDE: PrintGuide[] = [
  {
    id: "print",
    title: "Распечатать",
    steps: [
      "В документе нажмите «Печать» и выберите принтер «Демо-Печать (по пропуску)» — он уже установлен на рабочих ноутбуках.",
      "Подойдите к любому принтеру офиса и приложите пропуск к считывателю справа от экрана.",
      "На экране выберите свои задания и нажмите «Печать». Неотпечатанные задания удаляются через 24 часа.",
    ],
  },
  {
    id: "scan",
    title: "Отсканировать",
    steps: [
      "Приложите пропуск к считывателю и выберите «Сканировать в почту».",
      "Положите документ лицом вверх в верхний лоток или лицом вниз на стекло.",
      "Нажмите «Старт» — PDF придёт на вашу корпоративную почту в течение минуты.",
    ],
  },
  {
    id: "copy",
    title: "Сделать копию",
    steps: [
      "Приложите пропуск и выберите «Копирование».",
      "Задайте число копий и двустороннюю печать, если нужно.",
      "Нажмите «Старт». Цветные копии и A3 — только на цветном МФУ.",
    ],
  },
];

/** Если принтера нет в списке: установка вручную. */
export const PRINT_QUEUE_PATH = "\\\\print.example.invalid\\FollowMe";
