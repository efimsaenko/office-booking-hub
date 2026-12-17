import type { ContactRole, ServiceCategory } from "../../domain/catalog";
import { MOSCOW_3D_PRINTER } from "../../domain/moscow-floor";

export interface TopicSeed {
  id: string;
  title: string;
  category: ServiceCategory;
  description: string;
  keywords: string[];
  role: ContactRole;
  departmentId: string;
  canBook: boolean;
  sla: string;
}

/** Каталог «к кому обратиться»: вопрос → роль → конкретный человек для вашего отдела. */
export const TOPICS: TopicSeed[] = [
  { id: "vacation", title: "Отпуск и график работы", category: "HR", description: "Перенос отпуска, отгулы, гибкий график, удалённая работа.", keywords: ["отпуск", "отгул", "график", "удаленка", "удалёнка"], role: "hrbp", departmentId: "hr", canBook: true, sla: "Ответ в течение дня" },
  { id: "sick", title: "Больничный", category: "HR", description: "Как оформить больничный и куда передать номер ЭЛН.", keywords: ["больничный", "болею", "элн"], role: "hrbp", departmentId: "hr", canBook: false, sla: "Напишите в день открытия больничного" },
  { id: "certificate", title: "Справка с места работы", category: "HR", description: "Справка для визы, банка или детского сада — готовим за 2 рабочих дня.", keywords: ["справка", "виза", "банк"], role: "hrbp", departmentId: "hr", canBook: false, sla: "2 рабочих дня" },
  { id: "dms", title: "ДМС и льготы", category: "HR", description: "Подключение родственников, список клиник, компенсация спорта.", keywords: ["дмс", "страховка", "клиника", "льготы", "спорт"], role: "hrbp", departmentId: "hr", canBook: true, sla: "Ответ в течение дня" },
  { id: "learning", title: "Обучение и развитие", category: "HR", description: "Курсы, конференции, индивидуальный план развития.", keywords: ["курс", "обучение", "конференция", "развитие", "ипр"], role: "hrbp", departmentId: "hr", canBook: true, sla: "Встреча в течение недели" },
  { id: "transfer", title: "Перевод, повышение, смена роли", category: "HR", description: "Внутренние переводы и пересмотр условий — конфиденциально.", keywords: ["перевод", "повышение", "зарплата", "роль"], role: "hrbp", departmentId: "hr", canBook: true, sla: "Встреча в течение недели" },
  { id: "onboarding", title: "Адаптация новичка", category: "HR", description: "Первые недели: план адаптации, наставник, welcome-встречи.", keywords: ["новичок", "первый день", "адаптация", "онбординг"], role: "hrbp", departmentId: "hr", canBook: true, sla: "Встреча на первой неделе" },
  { id: "referral", title: "Рекомендовать кандидата", category: "HR", description: "Реферальная программа: бонус за успешного кандидата.", keywords: ["вакансия", "кандидат", "рекомендация", "реферал"], role: "recruiter", departmentId: "hr", canBook: true, sla: "Ответ за 2 дня" },
  { id: "salary", title: "Зарплата и расчётный листок", category: "Финансы", description: "Начисления, удержания, вопросы по расчётному листку.", keywords: ["зарплата", "зп", "аванс", "расчетный", "расчётка"], role: "payroll", departmentId: "finance", canBook: true, sla: "Ответ в течение дня" },
  { id: "ndfl", title: "Справка 2-НДФЛ", category: "Финансы", description: "Для налогового вычета, ипотеки или визы.", keywords: ["2-ндфл", "ндфл", "вычет", "ипотека"], role: "payroll", departmentId: "finance", canBook: false, sla: "3 рабочих дня" },
  { id: "business-trip", title: "Командировка и авансовый отчёт", category: "Финансы", description: "Суточные, билеты, гостиница и отчёт после поездки.", keywords: ["командировка", "суточные", "авансовый", "отчет"], role: "payroll", departmentId: "finance", canBook: true, sla: "Оформление за 3 дня до поездки" },
  { id: "refund", title: "Возмещение расходов", category: "Финансы", description: "Компенсация такси, обучения и рабочих покупок.", keywords: ["возмещение", "компенсация", "чек", "такси"], role: "payroll", departmentId: "finance", canBook: false, sla: "С ближайшей выплатой" },
  { id: "access", title: "Доступы и учётные записи", category: "IT", description: "Jira, Confluence, GitLab, BI — выдача и продление доступов.", keywords: ["доступ", "пароль", "учетка", "jira", "confluence", "gitlab"], role: "it", departmentId: "itsupport", canBook: true, sla: "4 рабочих часа" },
  { id: "laptop", title: "Ноутбук и техника", category: "IT", description: "Поломка, замена, второй монитор, гарнитура.", keywords: ["ноутбук", "монитор", "мышь", "гарнитура", "сломался"], role: "it", departmentId: "itsupport", canBook: true, sla: "1 рабочий день" },
  { id: "vpn", title: "VPN и удалённый доступ", category: "IT", description: "Подключение к корпоративной сети из дома.", keywords: ["vpn", "впн", "удаленный", "из дома"], role: "it", departmentId: "itsupport", canBook: true, sla: "4 рабочих часа" },
  { id: "mail", title: "Почта и календарь", category: "IT", description: "Почтовые рассылки, общие календари, подписи.", keywords: ["почта", "календарь", "outlook", "рассылка"], role: "it", departmentId: "itsupport", canBook: false, sla: "1 рабочий день" },
  { id: "pass", title: "Пропуск и гости", category: "Офис", description: "Пропуск для гостя или курьера, восстановление своего пропуска.", keywords: ["пропуск", "гость", "посетитель", "курьер"], role: "office", departmentId: "aho", canBook: false, sla: "Заявка за 2 часа до визита" },
  { id: "parking", title: "Парковка", category: "Офис", description: "Гостевые места и постоянная парковка сотрудников.", keywords: ["парковка", "машина", "место"], role: "office", departmentId: "aho", canBook: false, sla: "Ответ в течение дня" },
  { id: "workplace", title: "Рабочее место и мебель", category: "Офис", description: "Пересадка, кресло, стол, освещение.", keywords: ["стол", "кресло", "пересадка", "рабочее место"], role: "office", departmentId: "aho", canBook: true, sla: "3 рабочих дня" },
  { id: "business-trip-office", title: "Командировка в другой офис", category: "Офис", description: "Гостевое место, пропуск и Wi-Fi в офисе другого города — переключите город справа сверху, там будут местные контакты.", keywords: ["командировка", "гостевое место", "москва", "петербург", "спб", "мск"], role: "office", departmentId: "aho", canBook: true, sla: "Заявка за день до поездки" },
  { id: "supplies", title: "Канцелярия, кухня, климат", category: "Офис", description: "Закончился кофе, холодно, нужен блокнот — пишите.", keywords: ["канцелярия", "кофе", "кухня", "кондиционер", "холодно", "жарко"], role: "office", departmentId: "aho", canBook: false, sla: "В течение дня" },
  { id: "contract", title: "Договор с контрагентом", category: "Юристы", description: "Согласование договора с вендором, банком или подрядчиком.", keywords: ["договор", "контрагент", "согласование", "подрядчик"], role: "lawyer", departmentId: "legal", canBook: true, sla: "5 рабочих дней" },
  { id: "nda", title: "NDA и конфиденциальность", category: "Юристы", description: "Шаблон NDA и проверка соглашения от партнёра.", keywords: ["nda", "конфиденциальность", "соглашение"], role: "lawyer", departmentId: "legal", canBook: true, sla: "2 рабочих дня" },
  { id: "phishing", title: "Подозрительное письмо", category: "Безопасность", description: "Не открывайте вложения и ссылки — перешлите письмо в ИБ.", keywords: ["фишинг", "письмо", "вирус", "спам", "ссылка"], role: "security", departmentId: "infosec", canBook: false, sla: "Срочно, 15 минут" },
  { id: "incident", title: "Инцидент или утечка данных", category: "Безопасность", description: "Потеряли ноутбук, отправили данные не туда — сообщите сразу.", keywords: ["утечка", "инцидент", "потерял", "украли"], role: "security", departmentId: "infosec", canBook: false, sla: "Срочно, 15 минут" },
  { id: "conflict", title: "Конфликт интересов", category: "Комплаенс", description: "Декларация и консультация, если есть личный интерес в сделке.", keywords: ["конфликт интересов", "декларация", "родственник"], role: "compliance", departmentId: "compliance", canBook: true, sla: "3 рабочих дня" },
  { id: "aml", title: "Вопросы ПОД/ФТ", category: "Комплаенс", description: "Подозрительные операции, идентификация, запросы регулятора.", keywords: ["под/фт", "под фт", "отмывание", "идентификация", "115-фз"], role: "compliance", departmentId: "compliance", canBook: true, sla: "1 рабочий день" },
];

/** Закрепление HR бизнес-партнёров за отделами. */
export const HRBP_BY_DEPARTMENT: Record<string, string> = {
  dev: "e-demo15",
  product: "e-demo15",
  qa: "e-demo15",
  devops: "e-demo15",
  itsupport: "e-demo15",
  support: "e-demo16",
  marketing: "e-demo16",
  compliance: "e-demo16",
  infosec: "e-demo16",
  aho: "e-demo16",
  management: "e-demo17",
  hr: "e-demo17",
  finance: "e-demo17",
  legal: "e-demo17",
  partners: "e-demo16",
  gr: "e-demo16",
  mskoffice: "e-demo16",
};

/** Офис-менеджер и IT — свои в каждом городе. */
export const OFFICE_MANAGER_BY_OFFICE: Record<string, string> = { spb: "e-demo14", msk: "e-demo25" };

export const SHARED_CONTACTS: Record<Exclude<ContactRole, "hrbp" | "it">, string> = {
  recruiter: "e-demo03a",
  payroll: "e-demo19",
  lawyer: "e-demo20",
  office: "e-demo14",
  security: "e-demo13",
  compliance: "e-demo12",
};

/** IT-инженер закреплён за этажом. */
export const IT_BY_FLOOR: Record<string, string> = { f3: "e-demo21", f4: "e-demo21", f5: "e-demo09", m7: "e-demo26" };

const weekdays = [1, 2, 3, 4, 5];

/** Часы приёма специалистов (минуты от полуночи, слоты кратны 15 минутам). */
export const OFFICE_HOURS: { employeeId: string; weekday: number; startMin: number; endMin: number; slotMin: number }[] = [
  ...[1, 3].map((weekday) => ({ employeeId: "e-demo15", weekday, startMin: 660, endMin: 780, slotMin: 30 })),
  { employeeId: "e-demo15", weekday: 4, startMin: 900, endMin: 1020, slotMin: 30 },
  ...[2, 4].map((weekday) => ({ employeeId: "e-demo16", weekday, startMin: 660, endMin: 780, slotMin: 30 })),
  ...[1, 5].map((weekday) => ({ employeeId: "e-demo17", weekday, startMin: 840, endMin: 960, slotMin: 30 })),
  { employeeId: "e-demo03a", weekday: 3, startMin: 840, endMin: 1020, slotMin: 30 },
  ...[2, 4].map((weekday) => ({ employeeId: "e-demo19", weekday, startMin: 840, endMin: 960, slotMin: 30 })),
  ...weekdays.map((weekday) => ({ employeeId: "e-demo20", weekday, startMin: 960, endMin: 1050, slotMin: 30 })),
  ...weekdays.map((weekday) => ({ employeeId: "e-demo09", weekday, startMin: 600, endMin: 720, slotMin: 15 })),
  ...weekdays.map((weekday) => ({ employeeId: "e-demo21", weekday, startMin: 840, endMin: 960, slotMin: 15 })),
  { employeeId: "e-demo13", weekday: 3, startMin: 900, endMin: 1020, slotMin: 30 },
  { employeeId: "e-demo12", weekday: 2, startMin: 900, endMin: 1020, slotMin: 30 },
  ...weekdays.map((weekday) => ({ employeeId: "e-demo14", weekday, startMin: 540, endMin: 600, slotMin: 15 })),
  ...weekdays.map((weekday) => ({ employeeId: "e-demo25", weekday, startMin: 540, endMin: 600, slotMin: 15 })),
  ...weekdays.map((weekday) => ({ employeeId: "e-demo26", weekday, startMin: 660, endMin: 780, slotMin: 15 })),
];

/** Принтеры: печать по пропуску на любом из них. Точки — на плане этажа (единицы SVG). */
export const PRINTERS = [
  { id: "pr-f3", floorId: "f3", name: "МФУ у ресепшн", location: "Ресепшн, справа от стойки", model: "Kyocera TASKalfa 3253ci", features: ["Цвет", "A4", "Скан в почту", "Двусторонняя"], x: 262, y: 462 },
  { id: "pr-f4-color", floorId: "f4", name: "Цветное МФУ A3", location: "Зона печати у лифтов", model: "Kyocera TASKalfa 4054ci", features: ["Цвет", "A3", "Скан в почту", "Двусторонняя", "Степлер"], x: 562, y: 492 },
  { id: "pr-f4-mono", floorId: "f4", name: "Ч/б МФУ", location: "Зона печати у лифтов", model: "Kyocera ECOSYS M3655idn", features: ["Ч/б", "A4", "Скан в почту", "Двусторонняя"], x: 638, y: 492 },
  { id: "pr-f5", floorId: "f5", name: "МФУ у кухни", location: "Кухня, у входа из коридора", model: "Kyocera ECOSYS M3655idn", features: ["Ч/б", "A4", "Скан в почту"], x: 600, y: 165 },
  { id: "pr-m7", floorId: "m7", name: "МФУ у ресепшн", location: "Ресепшн, у переговорных", model: "Kyocera TASKalfa 3253ci", features: ["Цвет", "A4", "Скан в почту", "Двусторонняя"], x: 262, y: 612 },
  MOSCOW_3D_PRINTER,
] as const;
