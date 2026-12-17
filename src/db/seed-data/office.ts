import type { RoomKind } from "../../domain/catalog";
import { MOSCOW_OPEN_DESKS } from "../../domain/moscow-floor";
import type { FloorLayout, Rect } from "../schema";

/* Офис: три этажа бизнес-центра. Геометрия в единицах SVG (1200 × 660).
   Названия переговорок — виды спорта: Демо работает на развитие спорта. */

export const FLOOR_WIDTH = 1200;
export const FLOOR_HEIGHT = 660;

const OUTLINE: Rect = { x: 20, y: 20, w: 1160, h: 620 };
const CORRIDOR: Rect = { x: 30, y: 285, w: 1140, h: 60 };
const CORE = [
  { kind: "wc", label: "WC", rect: { x: 520, y: 190, w: 160, h: 90 } },
  { kind: "lift", label: "Лифты", rect: { x: 520, y: 350, w: 80, h: 90 } },
  { kind: "stairs", label: "Лестница", rect: { x: 605, y: 350, w: 75, h: 90 } },
] as const;

function layout(extra: FloorLayout["areas"]): FloorLayout {
  return {
    outline: OUTLINE,
    corridors: [CORRIDOR],
    areas: [...CORE.map((a) => ({ ...a, rect: { ...a.rect } })), ...extra],
  };
}

/** Два офиса: в Санкт-Петербурге три этажа, в Москве — один. */
export const OFFICES = [
  { id: "spb", city: "Санкт-Петербург", shortName: "СПб", address: "БЦ «Нева», 3–5 этажи" },
  { id: "msk", city: "Москва", shortName: "МСК", address: "БЦ «Пресня», 7 этаж" },
] as const;

export const FLOORS = [
  {
    id: "f3",
    officeId: "spb",
    level: 3,
    name: "3 этаж",
    layout: layout([
      { kind: "kitchen", label: "Кухня", rect: { x: 520, y: 30, w: 160, h: 150 } },
      { kind: "reception", label: "Ресепшн", rect: { x: 30, y: 350, w: 250, h: 130 } },
      { kind: "desks", label: "Флекс-места", rect: { x: 520, y: 450, w: 160, h: 180 } },
    ]),
  },
  {
    id: "f4",
    officeId: "spb",
    level: 4,
    name: "4 этаж",
    layout: layout([
      { kind: "kitchen", label: "Кофе-поинт", rect: { x: 520, y: 30, w: 160, h: 150 } },
      { kind: "print", label: "Печать", rect: { x: 520, y: 450, w: 160, h: 80 } },
      { kind: "lounge", label: "Тихая зона", rect: { x: 520, y: 540, w: 160, h: 90 } },
    ]),
  },
  {
    id: "f5",
    officeId: "spb",
    level: 5,
    name: "5 этаж",
    layout: layout([
      { kind: "kitchen", label: "Кухня", rect: { x: 520, y: 30, w: 160, h: 150 } },
      { kind: "library", label: "Библиотека", rect: { x: 520, y: 450, w: 160, h: 180 } },
    ]),
  },
  {
    id: "m7",
    officeId: "msk",
    level: 7,
    name: "7 этаж",
    layout: layout([
      { kind: "kitchen", label: "Кухня", rect: { x: 520, y: 30, w: 160, h: 150 } },
      { kind: "reception", label: "Ресепшн", rect: { x: 30, y: 350, w: 250, h: 280 } },
      { kind: "lounge", label: "Лаунж", rect: { x: 520, y: 450, w: 160, h: 180 } },
      { kind: "desks", label: "Места для командированных", rect: { x: 690, y: 350, w: 240, h: 280 } },
    ]),
  },
] as const;

export interface DepartmentSeed {
  id: string;
  name: string;
  shortName: string;
  description: string;
  color: string;
  floorId: string;
  zone: Rect;
  askAbout: string[];
  chat: string;
}

export const DEPARTMENTS: DepartmentSeed[] = [
  {
    id: "support",
    name: "Служба поддержки клиентов",
    shortName: "Поддержка",
    description:
      "Помогаем пользователям сервиса Демо 24/7: чаты, звонки, обращения. Первыми слышим, что болит у клиентов.",
    color: "#29c1e7",
    floorId: "f3",
    zone: { x: 290, y: 30, w: 220, h: 250 },
    askAbout: ["Жалобы и обращения клиентов", "Статистика обращений", "Скрипты и база знаний"],
    chat: "#support-team",
  },
  {
    id: "marketing",
    name: "Маркетинг и PR",
    shortName: "Маркетинг",
    description:
      "Бренд сервиса, внешние коммуникации, спортивные партнёрства и пресс-служба.",
    color: "#f472b6",
    floorId: "f3",
    zone: { x: 690, y: 30, w: 240, h: 250 },
    askAbout: ["Логотипы и брендбук", "Публикации и пресс-релизы", "Мерч и мероприятия"],
    chat: "#marketing",
  },
  {
    id: "aho",
    name: "Административно-хозяйственный отдел",
    shortName: "АХО",
    description:
      "Офис, пропуска, гости, переговорки, канцелярия, кухни и климат — всё, чтобы в офисе было удобно.",
    color: "#f59e0b",
    floorId: "f3",
    zone: { x: 30, y: 490, w: 250, h: 140 },
    askAbout: ["Пропуск и гости", "Парковка", "Рабочее место и мебель", "Ремонт и климат"],
    chat: "#office",
  },
  {
    id: "compliance",
    name: "Комплаенс и ПОД/ФТ",
    shortName: "Комплаенс",
    description:
      "Противодействие отмыванию доходов, идентификация клиентов, соответствие требованиям регулятора.",
    color: "#8b5cf6",
    floorId: "f3",
    zone: { x: 290, y: 350, w: 220, h: 280 },
    askAbout: ["Конфликт интересов", "Вопросы ПОД/ФТ", "Проверка контрагента"],
    chat: "#compliance",
  },
  {
    id: "infosec",
    name: "Информационная безопасность",
    shortName: "ИБ",
    description:
      "Защищаем платёжные данные и инфраструктуру, расследуем инциденты, учим не попадаться на фишинг.",
    color: "#ef4444",
    floorId: "f3",
    zone: { x: 690, y: 350, w: 240, h: 280 },
    askAbout: ["Подозрительное письмо", "Инцидент или утечка", "Доступ к чувствительным данным"],
    chat: "#security",
  },
  {
    id: "dev",
    name: "Разработка",
    shortName: "Разработка",
    description:
      "Платёжная платформа Демо: кошелёк, процессинг переводов, интеграции с вендорами и банками.",
    color: "#3b82f6",
    floorId: "f4",
    zone: { x: 30, y: 30, w: 480, h: 250 },
    askAbout: ["Интеграция с нашим API", "Архитектура и код-ревью", "Доработки (через продукт)"],
    chat: "#dev",
  },
  {
    id: "product",
    name: "Продукт и аналитика",
    shortName: "Продукт",
    description:
      "Развиваем личный кабинет: исследования пользователей, метрики, данные и отчётность.",
    color: "#00b500",
    floorId: "f4",
    zone: { x: 690, y: 30, w: 240, h: 250 },
    askAbout: ["Идеи по продукту", "Доступ к дашбордам", "Запрос на аналитику"],
    chat: "#product",
  },
  {
    id: "qa",
    name: "Тестирование (QA)",
    shortName: "QA",
    description: "Качество релизов: ручное и автоматизированное тестирование, нагрузочные тесты.",
    color: "#14b8a6",
    floorId: "f4",
    zone: { x: 30, y: 350, w: 250, h: 280 },
    askAbout: ["Тестовые стенды и данные", "Нашёл баг в продукте", "Регресс перед релизом"],
    chat: "#qa",
  },
  {
    id: "devops",
    name: "DevOps и инфраструктура",
    shortName: "DevOps",
    description: "Серверы, CI/CD, мониторинг и отказоустойчивость платёжного контура.",
    color: "#6366f1",
    floorId: "f4",
    zone: { x: 290, y: 350, w: 220, h: 280 },
    askAbout: ["Доступ к стендам и CI", "Инцидент в проде", "Мониторинг и алерты"],
    chat: "#devops",
  },
  {
    id: "itsupport",
    name: "IT-поддержка (Service Desk)",
    shortName: "Service Desk",
    description: "Ноутбуки, доступы, VPN, почта — всё, чтобы вы могли спокойно работать.",
    color: "#0ea5e9",
    floorId: "f4",
    zone: { x: 690, y: 350, w: 240, h: 280 },
    askAbout: ["Доступы и учётные записи", "Ноутбук и техника", "VPN и удалённая работа"],
    chat: "#it-help",
  },
  {
    id: "management",
    name: "Руководство",
    shortName: "Руководство",
    description:
      "Генеральный директор и топ-менеджмент: стратегия, ключевые партнёры, взаимодействие с регулятором.",
    color: "#393f6b",
    floorId: "f5",
    zone: { x: 290, y: 30, w: 220, h: 250 },
    askAbout: ["Стратегические инициативы", "Встреча с руководством — через приёмную"],
    chat: "#management",
  },
  {
    id: "hr",
    name: "Управление персоналом (HR)",
    shortName: "HR",
    description:
      "Подбор, адаптация, развитие и благополучие сотрудников. За каждым отделом закреплён свой HR бизнес-партнёр.",
    color: "#ec4899",
    floorId: "f5",
    zone: { x: 690, y: 30, w: 240, h: 250 },
    askAbout: ["Отпуск и график", "Больничный", "Справка с места работы", "ДМС", "Обучение"],
    chat: "#hr-help",
  },
  {
    id: "finance",
    name: "Финансы и бухгалтерия",
    shortName: "Финансы",
    description: "Бюджет, платежи, расчёт зарплаты и налоговая отчётность.",
    color: "#eab308",
    floorId: "f5",
    zone: { x: 30, y: 350, w: 480, h: 280 },
    askAbout: ["Зарплата и расчётный листок", "Справка 2-НДФЛ", "Командировки", "Возмещение расходов"],
    chat: "#finance-help",
  },
  {
    id: "legal",
    name: "Юридический департамент",
    shortName: "Юристы",
    description:
      "Договоры с вендорами и партнёрами, доверенности, защита интересов компании в спорах.",
    color: "#a855f7",
    floorId: "f5",
    zone: { x: 690, y: 350, w: 240, h: 280 },
    askAbout: ["Договор с контрагентом", "NDA", "Доверенности", "Претензии"],
    chat: "#legal",
  },
  // Москва, 7 этаж
  {
    id: "partners",
    name: "Работа с партнёрами",
    shortName: "Партнёры",
    description:
      "Подключение вендоров и банков к сервису, сопровождение партнёров, коммерческие условия.",
    color: "#0d9488",
    floorId: "m7",
    zone: { x: 30, y: 30, w: 480, h: 250 },
    askAbout: ["Подключение нового партнёра", "Условия и тарифы", "Встреча с вендором"],
    chat: "#partners",
  },
  {
    id: "gr",
    name: "GR и взаимодействие с регулятором",
    shortName: "GR",
    description: "Связь с регулятором, ФНС и отраслевыми ассоциациями, мониторинг законопроектов.",
    color: "#7c3aed",
    floorId: "m7",
    zone: { x: 690, y: 30, w: 240, h: 250 },
    askAbout: ["Запрос регулятора", "Изменения законодательства", "Отраслевые мероприятия"],
    chat: "#gr",
  },
  {
    id: "mskoffice",
    name: "Офис Москвы: АХО и IT",
    shortName: "Офис МСК",
    description:
      "Всё для работы в московском офисе: пропуска, гостевые места для командированных, техника и доступы.",
    color: "#ea580c",
    floorId: "m7",
    zone: { x: 290, y: 350, w: 220, h: 280 },
    askAbout: ["Гостевое место на время командировки", "Пропуск в БЦ", "Ноутбук, Wi-Fi, принтер"],
    chat: "#msk-office",
  },
];

export interface RoomSeed {
  id: string;
  name: string;
  floorId: string;
  kind: RoomKind;
  capacity: number;
  equipment: string[];
  rect: Rect;
  description: string;
}

export const ROOMS: RoomSeed[] = [
  // 3 этаж
  { id: "start", name: "Старт", floorId: "f3", kind: "hall", capacity: 30, equipment: ["projector", "vks", "speakerphone", "flipchart"], rect: { x: 30, y: 30, w: 250, h: 250 }, description: "Конференц-зал для общих собраний, обучений и встреч с партнёрами." },
  { id: "football", name: "Футбол", floorId: "f3", kind: "meeting", capacity: 8, equipment: ["tv", "vks", "whiteboard"], rect: { x: 940, y: 30, w: 230, h: 120 }, description: "Переговорка с панорамным окном и ВКС." },
  { id: "tennis", name: "Теннис", floorId: "f3", kind: "meeting", capacity: 4, equipment: ["tv"], rect: { x: 940, y: 160, w: 110, h: 120 }, description: "Небольшая переговорка для синков." },
  { id: "chess", name: "Шахматы", floorId: "f3", kind: "focus", capacity: 2, equipment: [], rect: { x: 1060, y: 160, w: 110, h: 120 }, description: "Фокус-комната для звонков и 1:1." },
  { id: "hockey", name: "Хоккей", floorId: "f3", kind: "meeting", capacity: 6, equipment: ["tv", "vks"], rect: { x: 940, y: 350, w: 230, h: 130 }, description: "Переговорка рядом с ИБ, удобна для разборов инцидентов." },
  { id: "golf", name: "Гольф", floorId: "f3", kind: "focus", capacity: 2, equipment: ["tv"], rect: { x: 940, y: 490, w: 110, h: 140 }, description: "Фокус-комната с экраном." },
  { id: "curling", name: "Керлинг", floorId: "f3", kind: "meeting", capacity: 4, equipment: ["whiteboard"], rect: { x: 1060, y: 490, w: 110, h: 140 }, description: "Комната с маркерной стеной для мозговых штурмов." },
  // 4 этаж
  { id: "basketball", name: "Баскетбол", floorId: "f4", kind: "meeting", capacity: 10, equipment: ["tv", "vks", "whiteboard"], rect: { x: 940, y: 30, w: 230, h: 120 }, description: "Главная переговорка разработки, здесь проходит стендап." },
  { id: "volleyball", name: "Волейбол", floorId: "f4", kind: "meeting", capacity: 6, equipment: ["tv", "vks"], rect: { x: 940, y: 160, w: 230, h: 120 }, description: "Переговорка продукта и аналитики." },
  { id: "rugby", name: "Регби", floorId: "f4", kind: "meeting", capacity: 12, equipment: ["projector", "vks", "whiteboard", "speakerphone"], rect: { x: 940, y: 350, w: 230, h: 130 }, description: "Большая переговорка для демо и планирования." },
  { id: "boxing", name: "Бокс", floorId: "f4", kind: "focus", capacity: 2, equipment: [], rect: { x: 940, y: 490, w: 110, h: 140 }, description: "Фокус-комната для созвонов." },
  { id: "surfing", name: "Сёрфинг", floorId: "f4", kind: "meeting", capacity: 4, equipment: ["tv"], rect: { x: 1060, y: 490, w: 110, h: 140 }, description: "Небольшая переговорка рядом с Service Desk." },
  // 5 этаж
  { id: "olymp", name: "Олимп", floorId: "f5", kind: "board", capacity: 16, equipment: ["tv", "vks", "speakerphone"], rect: { x: 30, y: 30, w: 250, h: 250 }, description: "Зал совета директоров и встреч с ключевыми партнёрами." },
  { id: "marathon", name: "Марафон", floorId: "f5", kind: "meeting", capacity: 8, equipment: ["tv", "vks", "whiteboard"], rect: { x: 940, y: 30, w: 230, h: 120 }, description: "Переговорка HR: собеседования, обучение." },
  { id: "biathlon", name: "Биатлон", floorId: "f5", kind: "meeting", capacity: 4, equipment: ["tv"], rect: { x: 940, y: 160, w: 110, h: 120 }, description: "Небольшая переговорка для консультаций." },
  { id: "fencing", name: "Фехтование", floorId: "f5", kind: "focus", capacity: 2, equipment: [], rect: { x: 1060, y: 160, w: 110, h: 120 }, description: "Тихая комната для разговоров один на один." },
  { id: "formula", name: "Формула", floorId: "f5", kind: "meeting", capacity: 6, equipment: ["tv", "vks"], rect: { x: 940, y: 350, w: 230, h: 130 }, description: "Переговорка финансов и юристов." },
  { id: "darts", name: "Дартс", floorId: "f5", kind: "focus", capacity: 2, equipment: ["tv"], rect: { x: 940, y: 490, w: 110, h: 140 }, description: "Фокус-комната с экраном." },
  { id: "billiards", name: "Бильярд", floorId: "f5", kind: "meeting", capacity: 4, equipment: ["whiteboard"], rect: { x: 1060, y: 490, w: 110, h: 140 }, description: "Комната для небольших встреч." },
  // Москва, 7 этаж
  { id: "handball", name: "Гандбол", floorId: "m7", kind: "meeting", capacity: 8, equipment: ["tv", "vks", "whiteboard"], rect: { x: 940, y: 30, w: 230, h: 120 }, description: "Главная переговорка московского офиса." },
  { id: "swimming", name: "Плавание", floorId: "m7", kind: "meeting", capacity: 4, equipment: ["tv"], rect: { x: 940, y: 160, w: 110, h: 120 }, description: "Небольшая переговорка для синков." },
  { id: "sambo", name: "Самбо", floorId: "m7", kind: "focus", capacity: 2, equipment: [], rect: { x: 1060, y: 160, w: 110, h: 120 }, description: "Фокус-комната для звонков." },
  { id: "regatta", name: "Регата", floorId: "m7", kind: "board", capacity: 12, equipment: ["tv", "vks", "speakerphone"], rect: { x: 940, y: 350, w: 230, h: 130 }, description: "Зал для встреч с партнёрами и регулятором." },
  { id: "badminton", name: "Бадминтон", floorId: "m7", kind: "meeting", capacity: 4, equipment: ["whiteboard"], rect: { x: 940, y: 490, w: 110, h: 140 }, description: "Комната с доской." },
  { id: "climbing", name: "Скалолазание", floorId: "m7", kind: "focus", capacity: 2, equipment: ["tv"], rect: { x: 1060, y: 490, w: 110, h: 140 }, description: "Фокус-комната с экраном." },
];

export function rectCenter(rect: Rect): { x: number; y: number } {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

export function floorLevel(floorId: string): number {
  return FLOORS.find((f) => f.id === floorId)?.level ?? 0;
}

/** Места для брони на день: сетка столов внутри зоны «desks» на плане этажа. */
function deskGrid(prefix: string, floorId: string, zone: string, area: Rect, cols: number, rows: number) {
  const stepX = area.w / cols;
  const stepY = (area.h - 40) / rows;
  return Array.from({ length: cols * rows }, (_, i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const n = String(i + 1).padStart(2, "0");
    return {
      id: `desk-${floorId}-${n}`,
      floorId,
      label: `${prefix}-${n}`,
      zone,
      x: Math.round(area.x + stepX * (c + 0.5)),
      y: Math.round(area.y + 40 + stepY * (r + 0.5)),
      features: i % 3 === 0 ? ["Монитор 27″", "Док-станция"] : i % 3 === 1 ? ["Монитор 24″"] : ["Ноутбучное место"],
    };
  });
}

export const DESKS = [
  ...deskGrid("П", "f3", "Флекс-места", { x: 520, y: 450, w: 160, h: 180 }, 2, 3),
  ...MOSCOW_OPEN_DESKS,
];
