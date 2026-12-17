import { addDaysKey, atLocal, todayKey, weekdayOf } from "./time";

export const MOSCOW_ACTIVITIES = [
  { id: "boxing", title: "Бокс", weekday: 2, minutes: 19 * 60, location: "Спортзал",
    description: "Разминка, базовая стойка и удары по лапам. Можно прийти на первую тренировку без опыта.",
    host: "Тренер по боксу", equipment: "Спортивная форма и вода. Перчатки и бинты уточните у организатора." },
  { id: "roller-club", title: "Роллер-клуб", weekday: 4, minutes: 19 * 60, location: "Роллердром",
    description: "Совместное катание и упражнения на баланс, повороты и торможение.",
    host: "Инструктор роллер-клуба", equipment: "Ролики, шлем и защита. Возможность проката уточните у организатора." },
  { id: "yoga", title: "Йога", weekday: 5, minutes: 18 * 60 + 30, location: "Студия",
    description: "Спокойная практика с дыханием и растяжкой. Упражнения можно адаптировать под свой уровень.",
    host: "Инструктор по йоге", equipment: "Удобная одежда и коврик." },
] as const;

export const SPB_ACTIVITIES = [
  { ...MOSCOW_ACTIVITIES[0], id: "spb-boxing", location: "Спортзал · Санкт-Петербург" },
  { ...MOSCOW_ACTIVITIES[2], id: "spb-yoga", location: "Студия у офиса · Санкт-Петербург" },
  { id: "spb-karting", title: "Картинг", weekday: 4, minutes: 19 * 60, location: "Крытый картодром",
    description: "Инструктаж, тренировочный заезд и заезд на время. Новичков и опытных участников разделим на группы.",
    host: "Инструктор картодрома", equipment: "Закрытая обувь и удобная одежда. Шлем выдадут на месте." },
  { id: "spb-english", title: "Английский язык", weekday: 3, minutes: 18 * 60, location: "Онлайн · разговорный клуб",
    description: "Разговорный курс для уровней A2–B1. Разбираем рабочую переписку, созвоны и презентации в парах.",
    host: "Преподаватель английского языка", equipment: "Блокнот или ноутбук. Пробное занятие доступно всем." },
] as const;
export const allActivities = [...MOSCOW_ACTIVITIES, ...SPB_ACTIVITIES];
export function capacityFor(id: string) {
  return id === "spb-karting" ? 8 : id === "spb-english" ? 10 : 16;
}
export function activityWeeks(now: number, officeId: string) {
  const today = todayKey(now);
  const monday = addDaysKey(today, 1 - weekdayOf(today));
  return (officeId === "spb" ? SPB_ACTIVITIES : MOSCOW_ACTIVITIES).map((activity) => {
    const sessions = [0, 7].map((offset) => {
      const start = atLocal(addDaysKey(monday, offset + activity.weekday - 1), activity.minutes);
      return { label: offset === 0 ? "Эта неделя" : "Следующая неделя", start, available: start > now };
    });
    return { ...activity, sessions };
  });
}

export const moscowActivityWeeks = (now: number) => activityWeeks(now, "msk");
