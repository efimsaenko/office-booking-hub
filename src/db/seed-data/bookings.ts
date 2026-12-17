import type { MeetingTypeId } from "../../domain/catalog";
import { overlaps, type Interval } from "../../domain/intervals";
import { expandWeekly, type WeeklyRule } from "../../domain/recurrence";
import { shortName } from "../../domain/text";
import { addDaysKey, atLocal, MINUTE, DAY, weekdayOf } from "../../domain/time";
import type { DurationVerdict } from "../../domain/feedback";
import type { NewBooking, NewDeskBooking, NewMeetingFeedback } from "../schema";
import type { RoomSeed } from "./office";
import type { PersonSeed } from "./people";
import { HRBP_BY_DEPARTMENT, OFFICE_HOURS, TOPICS } from "./services";
import { pick, randInt, sample, weighted, type Rng } from "./random";

interface PlanningSeed {
  departmentId: string | "heads" | "sprint";
  title: string;
  agenda: string;
  roomId: string;
  rule: WeeklyRule;
  startMin: number;
  durationMin: number;
  typeId?: MeetingTypeId;
}

/** Регулярные планерки отделов — то, что сотрудник видит в календаре и на карте. */
const PLANNINGS: PlanningSeed[] = [
  { departmentId: "dev", title: "Стендап разработки", agenda: "Что сделали вчера, что делаем сегодня, что блокирует. 15 минут, без обсуждения деталей.", roomId: "rugby", rule: { weekdays: [1, 2, 3, 4, 5] }, startMin: 600, durationMin: 15 },
  { departmentId: "product", title: "Планерка продукта", agenda: "Метрики сервиса за неделю, приоритеты бэклога, статусы исследований.", roomId: "basketball", rule: { weekdays: [2] }, startMin: 660, durationMin: 60 },
  { departmentId: "qa", title: "Планерка QA", agenda: "Статус регресса, блокирующие баги, готовность к релизу.", roomId: "volleyball", rule: { weekdays: [1, 4] }, startMin: 630, durationMin: 30 },
  { departmentId: "devops", title: "Планерка DevOps: инциденты и релизы", agenda: "Разбор инцидентов недели, план релизов, график дежурств.", roomId: "rugby", rule: { weekdays: [3] }, startMin: 720, durationMin: 30 },
  { departmentId: "itsupport", title: "Планерка Service Desk", agenda: "Очередь заявок, SLA, закупки техники для новичков.", roomId: "surfing", rule: { weekdays: [5] }, startMin: 570, durationMin: 30 },
  { departmentId: "support", title: "Планерка поддержки", agenda: "Нагрузка на линии, сложные обращения, обновления скриптов.", roomId: "start", rule: { weekdays: [1] }, startMin: 570, durationMin: 30 },
  { departmentId: "marketing", title: "Планерка маркетинга", agenda: "Контент-план, спортивные партнёрства, PR-повестка недели.", roomId: "football", rule: { weekdays: [3] }, startMin: 660, durationMin: 60 },
  { departmentId: "compliance", title: "Планерка комплаенса", agenda: "Изменения требований регулятора, проверки, отчётность.", roomId: "hockey", rule: { weekdays: [4] }, startMin: 720, durationMin: 30 },
  { departmentId: "infosec", title: "Планерка ИБ", agenda: "Инциденты недели, результаты фишинг-тестов, аудит доступов.", roomId: "curling", rule: { weekdays: [2] }, startMin: 960, durationMin: 30 },
  { departmentId: "aho", title: "Планерка АХО", agenda: "Заявки по офису, гости недели, закупки.", roomId: "tennis", rule: { weekdays: [1] }, startMin: 540, durationMin: 30 },
  { departmentId: "heads", title: "Планерка руководителей", agenda: "Ключевые метрики компании, решения недели, риски и эскалации.", roomId: "olymp", rule: { weekdays: [1] }, startMin: 660, durationMin: 60 },
  { departmentId: "hr", title: "Планерка HR", agenda: "Найм, адаптация новичков, обратная связь от бизнес-партнёров.", roomId: "marathon", rule: { weekdays: [2] }, startMin: 600, durationMin: 60 },
  { departmentId: "finance", title: "Планерка финансов", agenda: "Платёжный календарь, закрытие месяца, исполнение бюджета.", roomId: "formula", rule: { weekdays: [3] }, startMin: 600, durationMin: 60 },
  { departmentId: "legal", title: "Планерка юристов", agenda: "Договоры в работе, претензии, изменения законодательства.", roomId: "biathlon", rule: { weekdays: [4] }, startMin: 660, durationMin: 30 },
  { departmentId: "partners", title: "Планерка по партнёрам", agenda: "Воронка подключений, статусы договоров, встречи недели с вендорами и банками.", roomId: "regatta", rule: { weekdays: [1] }, startMin: 630, durationMin: 45 },
  { departmentId: "gr", title: "Планерка GR", agenda: "Запросы регулятора, законопроекты на контроле, отраслевые мероприятия.", roomId: "swimming", rule: { weekdays: [3] }, startMin: 660, durationMin: 30 },
  { departmentId: "sprint", title: "Демо спринта", agenda: "Команды разработки, продукта и QA показывают результаты двух недель. Вопросы — после каждого блока.", roomId: "start", rule: { weekdays: [5], intervalWeeks: 2 }, startMin: 960, durationMin: 60, typeId: "demo" },
];

const TITLES: Record<string, string[]> = {
  sync: ["Синк по интеграции с вендором", "Обсуждение релиза сервиса", "Разбор метрик конверсии", "Согласование ТЗ на выплаты", "Синк по антифроду", "Обсуждение API выплат", "Подготовка к проверке регулятора", "Синк по продукт", "Обсуждение лимитов переводов", "Квартальное планирование", "Разбор обращений клиентов", "Синк по идентификации", "Подготовка отчётности", "Обсуждение бюджета", "Разбор инцидента", "Синк с партнёрской командой"],
  interview: ["Собеседование: Backend-разработчик", "Собеседование: QA-инженер", "Собеседование: аналитик данных", "Собеседование: специалист поддержки", "Собеседование: DevOps-инженер", "Финальное интервью кандидата"],
  demo: ["Демо: новый онбординг в Кошельке", "Демо дашборда выплат", "Демо: идентификация через Госуслуги", "Демо нового личного кабинета"],
  workshop: ["Ретро спринта", "Мозговой штурм: акции к сезону РПЛ", "Воркшоп по CJM пополнения", "Обучение: фишинг-гигиена", "Воркшоп: OKR на квартал"],
  external: ["Встреча с партнёром-вендором", "Встреча с банком-партнёром", "Переговоры с платёжным агрегатором", "Встреча с аудитором"],
};

const AGENDAS: Record<string, string> = {
  sync: "Цель — договориться о следующих шагах. Итог: список задач с ответственными и сроками.",
  interview: "Знакомство, профессиональная часть, вопросы кандидата. Гостя встречаем на ресепшене.",
  demo: "Показ результата, обратная связь, решение о запуске.",
  workshop: "Формат с доской и стикерами. Ноутбуки не нужны.",
  external: "Внешние гости: заказать пропуска заранее через АХО.",
  "one-on-one": "Как дела, что мешает, развитие и обратная связь.",
};

export interface SeedBookings {
  bookings: NewBooking[];
  participants: { bookingId: string; employeeId: string }[];
  series: { id: string; rule: WeeklyRule; createdAt: number }[];
}

export function generateBookings({
  now,
  todayKey,
  rooms,
  people,
  rng,
}: {
  now: number;
  todayKey: string;
  rooms: RoomSeed[];
  people: PersonSeed[];
  rng: Rng;
}): SeedBookings {
  const out: SeedBookings = { bookings: [], participants: [], series: [] };
  const roomBusy = new Map<string, Interval[]>();
  const personBusy = new Map<string, Interval[]>();
  const byDept = groupBy(people, (p) => p.departmentId);
  const heads = people.filter((p) => p.appRole !== "employee" && p.managerId !== null && p.position.match(/Руковод|Директор|Генераль/));
  const ceo = people.find((p) => p.id === "e-demo01");
  const firstDay = addDaysKey(todayKey, -14);
  const lastDay = addDaysKey(todayKey, 10);
  const workdays = Array.from({ length: 25 }, (_, i) => addDaysKey(firstDay, i)).filter(
    (d) => weekdayOf(d) <= 5,
  );
  let counter = 0;

  const isFree = (map: Map<string, Interval[]>, id: string, iv: Interval) =>
    !(map.get(id) ?? []).some((b) => overlaps(b, iv));
  const mark = (map: Map<string, Interval[]>, id: string, iv: Interval) =>
    map.set(id, [...(map.get(id) ?? []), iv]);

  function add(
    booking: Omit<NewBooking, "id" | "createdAt" | "status" | "requiresCheckin" | "checkedInAt" | "source"> & {
      source?: NewBooking["source"];
    },
    participantIds: string[],
    allowRelease = true,
  ): boolean {
    const iv = { start: booking.startAt, end: booking.endAt };
    if (booking.roomId && !isFree(roomBusy, booking.roomId, iv)) return false;
    counter += 1;
    const id = `seed-${String(counter).padStart(5, "0")}`;
    const lifecycle = lifecycleFor(iv, now, rng, allowRelease && Boolean(booking.roomId));
    out.bookings.push({
      ...booking,
      id,
      source: booking.source ?? "seed",
      createdAt: booking.startAt - randInt(rng, 1, 10) * DAY,
      ...lifecycle,
    });
    const unique = [...new Set([booking.organizerId, ...participantIds])];
    unique.forEach((employeeId) => out.participants.push({ bookingId: id, employeeId }));
    if (booking.roomId) mark(roomBusy, booking.roomId, iv);
    if (lifecycle.status === "confirmed") unique.forEach((pid) => mark(personBusy, pid, iv));
    return true;
  }

  // 1. Регулярные планерки
  PLANNINGS.forEach((plan, index) => {
    const members =
      plan.departmentId === "heads"
        ? [...(ceo ? [ceo] : []), ...heads]
        : plan.departmentId === "sprint"
          ? [...(byDept.get("dev") ?? []), ...(byDept.get("product") ?? []), ...(byDept.get("qa") ?? [])]
          : (byDept.get(plan.departmentId) ?? []);
    if (members.length === 0) return;
    const firstKey = workdays.find((d) => plan.rule.weekdays.includes(weekdayOf(d)));
    if (!firstKey) return;
    const start = atLocal(firstKey, plan.startMin);
    const seriesId = `series-${index + 1}`;
    const rule: WeeklyRule = { ...plan.rule, untilDateKey: lastDay };
    out.series.push({ id: seriesId, rule, createdAt: start - 30 * DAY });
    const organizer = members[0];
    const departmentId = ["heads", "sprint"].includes(plan.departmentId)
      ? organizer.departmentId
      : plan.departmentId;
    expandWeekly({ start, end: start + plan.durationMin * MINUTE }, rule).forEach((occ) => {
      add(
        {
          roomId: plan.roomId,
          title: plan.title,
          typeId: plan.typeId ?? "planning",
          agenda: plan.agenda,
          departmentId,
          organizerId: organizer.id,
          startAt: occ.start,
          endAt: occ.end,
          seriesId,
        },
        members.map((m) => m.id),
        false,
      );
    });
  });

  // 2. Сценарий Анны: 1:1 с руководителем и онбординг
  seedAnnaStory({ todayKey, workdays, add, out });

  // 3. Записи к специалистам (часть слотов занята, часть свободна для демо)
  seedConsultations({ workdays, people, rooms, add, isFree, roomBusy, rng });

  // 4. Рабочие встречи, собеседования, демо — заполняем переговорки
  for (const day of workdays) {
    for (const room of rooms) {
      const density = room.kind === "hall" || room.kind === "board" ? 0.18 : room.kind === "focus" ? 0.34 : 0.4;
      let cursor = atLocal(day, 9 * 60 + randInt(rng, 0, 3) * 15);
      const dayEnd = atLocal(day, 19 * 60);
      while (cursor < dayEnd) {
        const durations = room.kind === "focus" ? [30, 30, 45, 60] : [30, 60, 60, 90, 120];
        const iv = { start: cursor, end: cursor + pick(rng, durations) * MINUTE };
        if (rng() < density && isFree(roomBusy, room.id, iv)) {
          const created = addAdHoc(room, iv, { people, byDept, personBusy, isFree, add, rng });
          cursor = created ? iv.end + pick(rng, [0, 0, 15, 30, 60]) * MINUTE : cursor + 30 * MINUTE;
        } else {
          cursor += pick(rng, [30, 60, 90]) * MINUTE;
        }
      }
    }
  }
  return out;
}

type AddFn = (
  booking: Omit<NewBooking, "id" | "createdAt" | "status" | "requiresCheckin" | "checkedInAt" | "source"> & {
    source?: NewBooking["source"];
  },
  participantIds: string[],
  allowRelease?: boolean,
) => boolean;

function lifecycleFor(iv: Interval, now: number, rng: Rng, canRelease: boolean) {
  if (iv.end <= now) {
    const roll = rng();
    if (canRelease && roll < 0.08) {
      return { status: "released" as const, requiresCheckin: true, checkedInAt: null };
    }
    if (roll < 0.12) return { status: "cancelled" as const, requiresCheckin: false, checkedInAt: null };
    return { status: "confirmed" as const, requiresCheckin: false, checkedInAt: iv.start + randInt(rng, 0, 6) * MINUTE };
  }
  if (iv.start <= now) {
    return { status: "confirmed" as const, requiresCheckin: false, checkedInAt: iv.start + 2 * MINUTE };
  }
  if (rng() < 0.03) return { status: "cancelled" as const, requiresCheckin: false, checkedInAt: null };
  return { status: "confirmed" as const, requiresCheckin: false, checkedInAt: null };
}

function seedAnnaStory({
  todayKey,
  workdays,
  add,
  out,
}: {
  todayKey: string;
  workdays: string[];
  add: AddFn;
  out: SeedBookings;
}) {
  const thursday = workdays.find((d) => weekdayOf(d) === 4);
  if (thursday) {
    const start = atLocal(thursday, 15 * 60);
    const rule: WeeklyRule = { weekdays: [4], untilDateKey: addDaysKey(todayKey, 10) };
    out.series.push({ id: "series-anna-1on1", rule, createdAt: start });
    expandWeekly({ start, end: start + 30 * MINUTE }, rule)
      .filter((occ) => occ.start >= atLocal(addDaysKey(todayKey, -12), 0))
      .forEach((occ) =>
        add(
          {
            roomId: "boxing",
            title: "1:1 Екатерина С. / Анна С.",
            typeId: "one-on-one",
            agenda: AGENDAS["one-on-one"],
            departmentId: "product",
            organizerId: "e-demo06",
            startAt: occ.start,
            endAt: occ.end,
            seriesId: "series-anna-1on1",
          },
          ["e-demo22"],
          false,
        ),
      );
  }
  const nextWorkday = workdays.find((d) => d > todayKey);
  if (nextWorkday) {
    add(
      {
        roomId: "volleyball",
        title: "Онбординг: знакомство с данными и дашбордами",
        typeId: "sync",
        agenda: "Где живут данные сервиса, какие дашборды смотрим каждое утро, кому задавать вопросы.",
        departmentId: "product",
        organizerId: "e-demo06",
        startAt: atLocal(nextWorkday, 14 * 60),
        endAt: atLocal(nextWorkday, 15 * 60),
      },
      ["e-demo22"],
      false,
    );
  }
  // Прошедшая встреча без ответа — на главной Анны появится опрос «Как прошла встреча?»
  const lastWorkday = workdays.filter((d) => d < todayKey).at(-1);
  if (lastWorkday) {
    const added = add(
      {
        roomId: "basketball",
        title: "Знакомство с командой продукта",
        typeId: "sync",
        agenda: "Кто чем занимается, как устроен спринт, где брать задачи.",
        departmentId: "product",
        organizerId: "e-demo06",
        startAt: atLocal(lastWorkday, 16 * 60),
        endAt: atLocal(lastWorkday, 17 * 60),
      },
      ["e-demo22", "e-demo05"],
      false,
    );
    const last = out.bookings.at(-1);
    if (added && last) out.bookings[out.bookings.length - 1] = { ...last, status: "confirmed", checkedInAt: last.startAt + 2 * MINUTE };
  }
  const firstDay = addDaysKey(todayKey, -12);
  const welcomeDay = workdays.find((d) => d >= firstDay);
  if (welcomeDay) {
    add(
      {
        roomId: "fencing",
        title: "Welcome-встреча с HR",
        typeId: "consultation",
        agenda: "План адаптации, наставник, ответы на вопросы первого дня.",
        departmentId: "hr",
        organizerId: "e-demo15",
        hostId: "e-demo15",
        topicId: "onboarding",
        startAt: atLocal(welcomeDay, 12 * 60),
        endAt: atLocal(welcomeDay, 12 * 60 + 30),
        source: "appointment",
      },
      ["e-demo22"],
      false,
    );
  }
}

function seedConsultations({
  workdays,
  people,
  rooms,
  add,
  isFree,
  roomBusy,
  rng,
}: {
  workdays: string[];
  people: PersonSeed[];
  rooms: RoomSeed[];
  add: AddFn;
  isFree: (map: Map<string, Interval[]>, id: string, iv: Interval) => boolean;
  roomBusy: Map<string, Interval[]>;
  rng: Rng;
}) {
  const peopleById = new Map(people.map((p) => [p.id, p]));
  for (const day of workdays) {
    const weekday = weekdayOf(day);
    for (const hours of OFFICE_HOURS.filter((h) => h.weekday === weekday)) {
      const host = peopleById.get(hours.employeeId);
      if (!host) continue;
      const role = host.roles[0];
      const topics = TOPICS.filter((t) => t.role === role && t.canBook);
      const clients =
        role === "hrbp"
          ? people.filter((p) => HRBP_BY_DEPARTMENT[p.departmentId] === host.id && p.id !== host.id && p.id !== "e-demo22")
          : people.filter((p) => p.id !== host.id && p.id !== "e-demo22");
      if (topics.length === 0 || clients.length === 0) continue;
      for (let m = hours.startMin; m + hours.slotMin <= hours.endMin; m += hours.slotMin) {
        if (rng() > 0.3) continue;
        const iv = { start: atLocal(day, m), end: atLocal(day, m + hours.slotMin) };
        const room = rooms.find(
          (r) => r.floorId === host.floorId && r.capacity <= 4 && isFree(roomBusy, r.id, iv),
        );
        const client = pick(rng, clients);
        const topic = pick(rng, topics);
        add(
          {
            roomId: room?.id ?? null,
            title: `Консультация: ${topic.title}`,
            typeId: "consultation",
            agenda: topic.description,
            departmentId: host.departmentId,
            organizerId: client.id,
            hostId: host.id,
            topicId: topic.id,
            startAt: iv.start,
            endAt: iv.end,
            source: "appointment",
          },
          [host.id],
          false,
        );
      }
    }
  }
}

function addAdHoc(
  room: RoomSeed,
  iv: Interval,
  ctx: {
    people: PersonSeed[];
    byDept: Map<string, PersonSeed[]>;
    personBusy: Map<string, Interval[]>;
    isFree: (map: Map<string, Interval[]>, id: string, iv: Interval) => boolean;
    add: AddFn;
    rng: Rng;
  },
): boolean {
  const { rng } = ctx;
  const sameFloor = ctx.people.filter((p) => p.floorId === room.floorId && p.id !== "e-demo22");
  const pool = rng() < 0.75 && sameFloor.length > 0 ? sameFloor : ctx.people.filter((p) => p.id !== "e-demo22");
  const organizer = pick(rng, pool);
  if (!ctx.isFree(ctx.personBusy, organizer.id, iv)) return false;

  const typeId = weighted(rng, {
    sync: 45,
    "one-on-one": room.capacity <= 4 ? 25 : 6,
    interview: 10,
    demo: room.capacity >= 6 ? 8 : 0,
    workshop: room.capacity >= 4 ? 10 : 0,
    external: room.capacity >= 4 ? 8 : 0,
  });
  const colleagues = (ctx.byDept.get(organizer.departmentId) ?? []).filter(
    (p) => p.id !== organizer.id && p.id !== "e-demo22" && ctx.isFree(ctx.personBusy, p.id, iv),
  );
  const others = ctx.people.filter(
    (p) => p.departmentId !== organizer.departmentId && p.id !== "e-demo22" && ctx.isFree(ctx.personBusy, p.id, iv),
  );

  let participants: PersonSeed[];
  let title: string;
  if (typeId === "one-on-one") {
    const partner = colleagues[0];
    if (!partner) return false;
    participants = [partner];
    title = `1:1 ${shortName(organizer.fullName)} / ${shortName(partner.fullName)}`;
  } else {
    const max = Math.max(1, Math.min(room.capacity, 8) - 1);
    const fromTeam = sample(rng, colleagues, randInt(rng, 1, Math.min(max, Math.max(1, colleagues.length))));
    const guests = typeId === "interview" ? [] : sample(rng, others, randInt(rng, 0, Math.max(0, max - fromTeam.length)));
    participants = [...fromTeam, ...guests];
    title = pick(rng, TITLES[typeId] ?? TITLES.sync);
  }

  return ctx.add(
    {
      roomId: room.id,
      title,
      typeId,
      agenda: AGENDAS[typeId] ?? AGENDAS.sync,
      departmentId: organizer.departmentId,
      organizerId: organizer.id,
      startAt: iv.start,
      endAt: iv.end,
    },
    participants.map((p) => p.id),
  );
}

function groupBy<T>(list: readonly T[], key: (item: T) => string): Map<string, T[]> {
  return list.reduce((map, item) => {
    const k = key(item);
    return map.set(k, [...(map.get(k) ?? []), item]);
  }, new Map<string, T[]>());
}

/* Ответы на опрос после встречи за прошедшие две недели: по ним «Аналитика» и диалог брони
   подсказывают длительность. Встречи последних суток оставлены без ответов — их предлагают
   оценить на главной. Профили подобраны так, чтобы на демо были видны оба совета. */
const FEEDBACK_PROFILE: Record<MeetingTypeId, { useful: number; shorter: number; longer: number }> = {
  planning: { useful: 0.62, shorter: 0.55, longer: 0.05 },
  sync: { useful: 0.8, shorter: 0.3, longer: 0.1 },
  "one-on-one": { useful: 0.92, shorter: 0.1, longer: 0.15 },
  consultation: { useful: 0.9, shorter: 0.15, longer: 0.1 },
  interview: { useful: 0.85, shorter: 0.1, longer: 0.1 },
  demo: { useful: 0.75, shorter: 0.25, longer: 0.1 },
  workshop: { useful: 0.82, shorter: 0.1, longer: 0.5 },
  external: { useful: 0.7, shorter: 0.2, longer: 0.15 },
};
const FEEDBACK_ANSWER_RATE = 0.45;

export function generateFeedback({
  bookings,
  participants,
  now,
  rng,
}: {
  bookings: NewBooking[];
  participants: SeedBookings["participants"];
  now: number;
  rng: Rng;
}): NewMeetingFeedback[] {
  const answered = new Map(bookings.filter((b) => b.status === "confirmed" && b.endAt <= now - DAY).map((b) => [b.id, b]));
  return participants.flatMap((p) => {
    const booking = answered.get(p.bookingId);
    // Анна — новичок: её ответов нет, опрос по недавним встречам она увидит на главной
    if (!booking || p.employeeId === "e-demo22" || rng() > FEEDBACK_ANSWER_RATE) return [];
    const profile = FEEDBACK_PROFILE[booking.typeId];
    const roll = rng();
    const duration: DurationVerdict = roll < profile.shorter ? "shorter" : roll < profile.shorter + profile.longer ? "longer" : "ok";
    return [{
      bookingId: booking.id,
      employeeId: p.employeeId,
      useful: rng() < profile.useful,
      duration,
      createdAt: booking.endAt + randInt(rng, 5, 120) * MINUTE,
    }];
  });
}

/* Брони мест на ближайшие рабочие дни: сегодня места заняты и подтверждены (кто-то уже на месте),
   на следующие дни — ждут подтверждения накануне вечером. Анна мест не бронировала — на демо бронирует сама. */
export function generateDeskBookings({
  now,
  todayKey,
  people,
  desks,
}: {
  now: number;
  todayKey: string;
  people: PersonSeed[];
  desks: readonly { id: string; floorId: string }[];
}): NewDeskBooking[] {
  const days: string[] = [];
  for (let d = todayKey; days.length < 4; d = addDaysKey(d, 1)) if (weekdayOf(d) <= 5) days.push(d);
  const zones = [
    { floorId: "m7", perDay: [5, 3, 2, 1] },
    { floorId: "f3", perDay: [3, 2, 1, 0] },
  ];
  return zones.flatMap(({ floorId, perDay }) => {
    const staff = people.filter((p) => p.floorId === floorId && p.id !== "e-demo22");
    const floorDesks = desks.filter((desk) => desk.floorId === floorId);
    if (!staff.length) return [];
    return days.flatMap((day, di) =>
      Array.from({ length: Math.min(perDay[di], floorDesks.length, 2) }, (_, i) => {
        const isToday = day === todayKey;
        const arrived = isToday && i % 2 === 0 && now >= atLocal(day, 9 * 60 + 15);
        return {
          id: `seed-desk-${floorId}-${day}-${i}`,
          deskId: floorDesks[(i + di) % floorDesks.length].id,
          employeeId: staff[(i * 3 + di) % staff.length].id,
          dateKey: day,
          status: isToday ? (arrived ? ("checked_in" as const) : ("confirmed" as const)) : ("booked" as const),
          createdAt: now - (di + 2) * DAY,
          confirmedAt: isToday ? atLocal(day, 8 * 60) : null,
          checkedInAt: arrived ? atLocal(day, 9 * 60 + 15) : null,
          confirmRequestedAt: null,
        };
      }),
    );
  });
}
