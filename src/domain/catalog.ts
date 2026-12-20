/* Справочники предметной области: типы встреч, оборудование, роли «к кому обратиться». */

export const MEETING_TYPES = [
  {
    id: "planning",
    label: "Планерка",
    description: "Регулярная встреча команды: статусы, приоритеты, блокеры",
    color: "#00b500",
  },
  {
    id: "sync",
    label: "Рабочая встреча",
    description: "Обсуждение задачи или проекта с конкретной целью",
    color: "#3b82f6",
  },
  {
    id: "one-on-one",
    label: "1:1",
    description: "Личная встреча руководителя и сотрудника",
    color: "#8b5cf6",
  },
  {
    id: "consultation",
    label: "Консультация",
    description: "Запись к специалисту: HR, IT, бухгалтерия, юристы",
    color: "#ec4899",
  },
  {
    id: "interview",
    label: "Собеседование",
    description: "Встреча с кандидатом",
    color: "#f59e0b",
  },
  {
    id: "demo",
    label: "Демо",
    description: "Показ результата спринта или продукта",
    color: "#29c1e7",
  },
  {
    id: "workshop",
    label: "Воркшоп",
    description: "Мозговой штурм, ретро, обучение",
    color: "#f97316",
  },
  {
    id: "external",
    label: "Встреча с партнёром",
    description: "Внешние гости: вендоры, банки, регулятор",
    color: "#393f6b",
  },
] as const;

export type MeetingTypeId = (typeof MEETING_TYPES)[number]["id"];
export type MeetingType = (typeof MEETING_TYPES)[number];

export const MEETING_TYPE_IDS = MEETING_TYPES.map((t) => t.id) as [MeetingTypeId, ...MeetingTypeId[]];

export function meetingType(id: string): MeetingType {
  return MEETING_TYPES.find((t) => t.id === id) ?? MEETING_TYPES[1];
}

export const EQUIPMENT = {
  camera: "Камера",
  tv: "Телевизор",
  vks: "ВКС",
  whiteboard: "Доска",
  projector: "Проектор",
  speakerphone: "Спикерфон",
  flipchart: "Флипчарт",
} as const;

export type EquipmentId = keyof typeof EQUIPMENT;
export const EQUIPMENT_IDS = Object.keys(EQUIPMENT) as EquipmentId[];

export function equipmentLabel(id: string): string {
  return EQUIPMENT[id as EquipmentId] ?? id;
}

export const CONTACT_ROLES = {
  hrbp: { label: "HR бизнес-партнёр", short: "Мой HR", hint: "Отпуск, переводы, развитие, адаптация" },
  recruiter: { label: "Рекрутер", short: "Рекрутер", hint: "Вакансии и рекомендации кандидатов" },
  it: { label: "IT-поддержка", short: "IT-поддержка", hint: "Доступы, ноутбук, VPN, почта" },
  payroll: { label: "Расчётный бухгалтер", short: "Бухгалтер", hint: "Зарплата, 2-НДФЛ, авансовые отчёты" },
  lawyer: { label: "Юрист", short: "Юрист", hint: "Договоры, NDA, доверенности" },
  office: { label: "Офис-менеджер", short: "Офис", hint: "Пропуска, гости, канцелярия, рабочее место" },
  security: { label: "Информационная безопасность", short: "ИБ", hint: "Фишинг, инциденты, доступы к данным" },
  compliance: { label: "Комплаенс-офицер", short: "Комплаенс", hint: "Конфликт интересов, ПОД/ФТ" },
} as const;

export type ContactRole = keyof typeof CONTACT_ROLES;
export const CONTACT_ROLE_IDS = Object.keys(CONTACT_ROLES) as ContactRole[];

export const SERVICE_CATEGORIES = [
  "HR",
  "Финансы",
  "IT",
  "Офис",
  "Юристы",
  "Безопасность",
  "Комплаенс",
] as const;

export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];

export const ROOM_KINDS = {
  meeting: "Переговорная",
  focus: "Фокус-комната",
  hall: "Конференц-зал",
  board: "Зал совета",
} as const;

export type RoomKind = keyof typeof ROOM_KINDS;

export const APP_ROLES = {
  employee: "Сотрудник",
  manager: "Глава подразделения",
  admin: "Офис-менеджер",
} as const;

export type AppRole = keyof typeof APP_ROLES;
