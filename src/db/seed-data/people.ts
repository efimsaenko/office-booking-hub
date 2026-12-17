import type { AppRole, ContactRole } from "../../domain/catalog";
import { addDaysKey } from "../../domain/time";
import type { Rect } from "../schema";
import { DEPARTMENTS, floorLevel } from "./office";
import type { Rng } from "./random";
import { pick, randInt } from "./random";

export interface PersonSeed {
  id: string;
  fullName: string;
  position: string;
  departmentId: string;
  managerId: string | null;
  floorId: string;
  deskX: number;
  deskY: number;
  email: string;
  phone: string;
  telegram: string;
  appRole: AppRole;
  roles: ContactRole[];
  about: string | null;
  hiredAt: string;
  avatarHue: number;
}

interface KeyPerson {
  id: string;
  first: string;
  last: string;
  position: string;
  departmentId: string;
  appRole?: AppRole;
  roles?: ContactRole[];
  isHead?: boolean;
  hiredDaysAgo?: number;
  about?: string;
}

/** Ключевые люди сценария демо. Все имена вымышленные. */
export const KEY_PEOPLE: KeyPerson[] = [
  { id: "e-demo01", first: "Участник", last: "01", position: "Генеральный директор", departmentId: "management", appRole: "manager", isHead: true },
  { id: "e-demo02", first: "Участник", last: "02", position: "Директор по персоналу", departmentId: "hr", appRole: "manager", isHead: true },
  { id: "e-demo03", first: "Участник", last: "03", position: "Финансовый директор", departmentId: "finance", appRole: "manager", isHead: true },
  { id: "e-demo04", first: "Участник", last: "04", position: "Директор юридического департамента", departmentId: "legal", appRole: "manager", isHead: true },
  { id: "e-demo05", first: "Участник", last: "05", position: "Руководитель разработки", departmentId: "dev", appRole: "manager", isHead: true, about: "Отвечаю за платёжную платформу. По архитектурным вопросам — смело пишите." },
  { id: "e-demo06", first: "Участник", last: "06", position: "Директор по продукту", departmentId: "product", appRole: "manager", isHead: true },
  { id: "e-demo07", first: "Участник", last: "07", position: "Руководитель QA", departmentId: "qa", appRole: "manager", isHead: true },
  { id: "e-demo08", first: "Участник", last: "08", position: "Руководитель DevOps", departmentId: "devops", appRole: "manager", isHead: true },
  { id: "e-demo09", first: "Участник", last: "09", position: "Руководитель Service Desk", departmentId: "itsupport", appRole: "manager", roles: ["it"], isHead: true },
  { id: "e-demo10", first: "Участник", last: "10", position: "Руководитель службы поддержки", departmentId: "support", appRole: "manager", isHead: true },
  { id: "e-demo11", first: "Участник", last: "11", position: "Директор по маркетингу", departmentId: "marketing", appRole: "manager", isHead: true },
  { id: "e-demo12", first: "Участник", last: "12", position: "Руководитель комплаенса", departmentId: "compliance", appRole: "manager", roles: ["compliance"], isHead: true },
  { id: "e-demo13", first: "Участник", last: "13", position: "Директор по информационной безопасности", departmentId: "infosec", appRole: "manager", roles: ["security"], isHead: true },
  { id: "e-demo14", first: "Участник", last: "14", position: "Руководитель АХО, офис-менеджер", departmentId: "aho", appRole: "admin", roles: ["office"], isHead: true, about: "Отвечаю за офис и переговорки. Если что-то сломалось или нужен пропуск гостю — ко мне." },
  { id: "e-demo15", first: "Участник", last: "15", position: "HR бизнес-партнёр", departmentId: "hr", roles: ["hrbp"], about: "Веду разработку, продукт, QA, DevOps и Service Desk: отпуск, развитие, адаптация, любые рабочие вопросы." },
  { id: "e-demo16", first: "Участник", last: "16", position: "HR бизнес-партнёр", departmentId: "hr", roles: ["hrbp"], about: "Веду поддержку, маркетинг, комплаенс, ИБ и АХО." },
  { id: "e-demo17", first: "Участник", last: "17", position: "HR бизнес-партнёр", departmentId: "hr", roles: ["hrbp"], about: "Веду руководство, HR, финансы и юристов." },
  { id: "e-demo03a", first: "Участник", last: "18", position: "Рекрутер", departmentId: "hr", roles: ["recruiter"], about: "Ищу людей в команду Демо. Рекомендуйте друзей — за успешного кандидата бонус." },
  { id: "e-demo19", first: "Участник", last: "19", position: "Расчётный бухгалтер", departmentId: "finance", roles: ["payroll"] },
  { id: "e-demo20", first: "Участник", last: "20", position: "Ведущий юрист", departmentId: "legal", roles: ["lawyer"] },
  { id: "e-demo21", first: "Участник", last: "21", position: "Инженер Service Desk", departmentId: "itsupport", roles: ["it"] },
  { id: "e-demo22", first: "Участник", last: "22", position: "Аналитик данных", departmentId: "product", hiredDaysAgo: 12, about: "Новичок в команде продукта: метрики сервиса и дашборды." },
  // Москва
  { id: "e-demo23", first: "Участник", last: "23", position: "Директор по работе с партнёрами", departmentId: "partners", appRole: "manager", isHead: true },
  { id: "e-demo24", first: "Участник", last: "24", position: "Руководитель GR", departmentId: "gr", appRole: "manager", isHead: true },
  { id: "e-demo25", first: "Участник", last: "25", position: "Офис-менеджер, Москва", departmentId: "mskoffice", appRole: "admin", roles: ["office"], isHead: true, about: "Встречаю командированных коллег: гостевое место, пропуск, Wi-Fi — пишите заранее." },
  { id: "e-demo26", first: "Участник", last: "26", position: "IT-инженер, Москва", departmentId: "mskoffice", roles: ["it"] },
];

const HEADCOUNT: Record<string, number> = {
  management: 4, hr: 6, finance: 6, legal: 4, dev: 12, product: 8, qa: 6,
  devops: 5, itsupport: 4, support: 10, marketing: 5, compliance: 5, infosec: 4, aho: 3,
  partners: 8, gr: 4, mskoffice: 3,
};

const POSITIONS: Record<string, string[]> = {
  management: ["Заместитель генерального директора", "Коммерческий директор", "Помощник руководителя"],
  hr: ["Специалист по кадровому делопроизводству"],
  finance: ["Бухгалтер", "Финансовый аналитик", "Казначей"],
  legal: ["Юрист", "Юрист по договорной работе"],
  dev: ["Backend-разработчик", "Frontend-разработчик", "Ведущий разработчик", "Mobile-разработчик", "Архитектор"],
  product: ["Продакт-менеджер", "Аналитик данных", "UX-исследователь", "Продуктовый дизайнер", "BI-аналитик"],
  qa: ["QA-инженер", "Инженер по автотестам", "Инженер по нагрузочному тестированию"],
  devops: ["DevOps-инженер", "SRE-инженер", "Системный администратор"],
  itsupport: ["Инженер Service Desk"],
  support: ["Специалист поддержки", "Старший специалист поддержки", "Тимлид поддержки"],
  marketing: ["PR-менеджер", "SMM-менеджер", "Дизайнер", "Бренд-менеджер"],
  compliance: ["Комплаенс-офицер", "Аналитик ПОД/ФТ"],
  infosec: ["Аналитик SOC", "Инженер ИБ"],
  aho: ["Администратор ресепшн", "Специалист АХО"],
  partners: ["Менеджер по работе с партнёрами", "Аккаунт-менеджер", "Аналитик партнёрской сети"],
  gr: ["Специалист по GR", "Аналитик регуляторики"],
  mskoffice: ["Администратор ресепшн"],
};

const MALE_FIRST = ["Александр", "Антон", "Артур", "Вадим", "Владимир", "Глеб", "Денис", "Евгений", "Егор", "Иван", "Илья", "Кирилл", "Михаил", "Никита", "Олег", "Станислав", "Тимур", "Фёдор", "Ярослав", "Георгий"];
const FEMALE_FIRST = ["Анастасия", "Валерия", "Дарья", "Евгения", "Елизавета", "Карина", "Кристина", "Марина", "Надежда", "Полина", "Софья", "Ульяна", "Яна", "Алёна", "Вера", "Диана", "Вероника", "Оксана", "Людмила", "Милана"];
const SURNAMES = ["Кузнецов", "Попков", "Васильев", "Петров", "Новиков", "Волков", "Алексеев", "Степанов", "Семёнов", "Голубев", "Виноградов", "Богданов", "Тарасов", "Беляев", "Медведев", "Антонов", "Жуков", "Баранов", "Филиппов", "Калинин", "Гаврилов", "Мельников", "Щербаков", "Крылов", "Максимов", "Сорокин", "Кудрявцев", "Абрамов", "Ершов", "Ильин", "Миронов", "Тихонов", "Фомин", "Герасимов", "Осипов", "Давыдов", "Марков", "Логинов", "Чернов", "Афанасьев", "Савельев", "Рябов", "Зуев", "Шубин", "Лавров", "Носов", "Котов", "Быков", "Широков", "Панов", "Суворов", "Дьяконов", "Ширяев", "Горбунов", "Лукин", "Рыбаков", "Мухин", "Соловьёв", "Карпов", "Блинов"];

const TRANSLIT: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y",
  к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f",
  х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
};

export function translit(value: string): string {
  return [...value.toLowerCase()].map((ch) => TRANSLIT[ch] ?? ch).join("");
}

function femaleSurname(male: string): string {
  if (male.endsWith("ий")) return `${male.slice(0, -2)}ая`;
  return `${male}а`;
}

/** Места в зоне отдела — сетка столов, отцентрованная по зоне. */
function deskGrid(zone: Rect, count: number): { x: number; y: number }[] {
  const gap = 44;
  const padX = 28;
  const padTop = 50;
  const cols = Math.max(1, Math.floor((zone.w - 2 * padX) / gap) + 1);
  const offsetX = zone.x + (zone.w - (cols - 1) * gap) / 2;
  return Array.from({ length: count }, (_, i) => ({
    x: offsetX + (i % cols) * gap,
    y: zone.y + padTop + Math.floor(i / cols) * gap,
  }));
}

export function buildPeople(todayKey: string, rng: Rng): PersonSeed[] {
  const usedNames = new Set(KEY_PEOPLE.map((p) => `${p.first} ${p.last}`));
  const heads = new Map(KEY_PEOPLE.filter((p) => p.isHead).map((p) => [p.departmentId, p.id]));
  const ceoId = heads.get("management") ?? null;
  const result: PersonSeed[] = [];
  let generated = 0;

  for (const dept of DEPARTMENTS) {
    const keyInDept = KEY_PEOPLE.filter((p) => p.departmentId === dept.id).sort(
      (a, b) => Number(Boolean(b.isHead)) - Number(Boolean(a.isHead)),
    );
    const extraCount = Math.max(0, (HEADCOUNT[dept.id] ?? 0) - keyInDept.length);
    const extras: KeyPerson[] = Array.from({ length: extraCount }, () => {
      const isFemale = rng() < 0.5;
      let first = "";
      let last = "";
      do {
        first = pick(rng, isFemale ? FEMALE_FIRST : MALE_FIRST);
        const surname = pick(rng, SURNAMES);
        last = isFemale ? femaleSurname(surname) : surname;
      } while (usedNames.has(`${first} ${last}`));
      usedNames.add(`${first} ${last}`);
      generated += 1;
      return {
        id: `e-g${String(generated).padStart(3, "0")}`,
        first,
        last,
        position: pick(rng, POSITIONS[dept.id] ?? ["Специалист"]),
        departmentId: dept.id,
      };
    });

    const members = [...keyInDept, ...extras];
    const desks = deskGrid(dept.zone, members.length);
    const level = floorLevel(dept.floorId);
    const headId = heads.get(dept.id) ?? null;

    members.forEach((person, i) => {
      const hiredDaysAgo = person.hiredDaysAgo ?? (rng() < 0.05 ? randInt(rng, 3, 25) : randInt(rng, 60, 2200));
      const login = `${translit(person.first)}.${translit(person.last)}`;
      result.push({
        id: person.id,
        fullName: `${person.first} ${person.last}`,
        position: person.position,
        departmentId: dept.id,
        managerId: person.id === headId ? (person.id === ceoId ? null : ceoId) : headId,
        floorId: dept.floorId,
        deskX: Math.round(desks[i].x),
        deskY: Math.round(desks[i].y),
        email: `${login}@example.invalid`,
        phone: `доб. ${level}${String(i + 10 + DEPARTMENTS.indexOf(dept) * 20).padStart(3, "0")}`,
        telegram: `@${login.replace(".", "_")}`,
        appRole: person.appRole ?? "employee",
        roles: person.roles ?? [],
        about: person.about ?? null,
        hiredAt: addDaysKey(todayKey, -hiredDaysAgo),
        avatarHue: randInt(rng, 0, 359),
      });
    });
  }
  return result;
}
