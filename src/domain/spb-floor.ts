import type { FloorLayout, Rect } from "../db/schema";
import type { Point, Segment } from "./route";

const rect = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });
export const rectMiddle = (r: Rect): Point => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const h = (y: number, from: number, to: number): Segment => ({ a: { x: from, y }, b: { x: to, y } });
const v = (x: number, from: number, to: number): Segment => ({ a: { x, y: from }, b: { x, y: to } });
const row = (y: number, ...xs: number[]) => xs.map((x) => ({ x, y }));
const block = (xs: number[], ys: number[]) => ys.flatMap((y) => row(y, ...xs));

export interface SpbPlace {
  id: string;
  floorId: string;
  name: string;
  kind: "kitchen" | "massage" | "lounge" | "hall";
  rect: Rect;
  target: Point;
  description: string;
  provisions?: string;
  breakfast?: string;
}

interface WorkZone {
  key: string;
  name: string;
  zone: Rect;
  seats: Point[];
  drawDesks?: boolean;
  position?: string;
}
const work = (key: string, name: string, zone: Rect, seats: Point[], drawDesks = false, position?: string): WorkZone =>
  ({ key, name, zone, seats, drawDesks, position });

export const SPB_WIDTH = 2483;
export const SPB_WEST_EDGE = 856;
export const SPB_OPEN_BANKS = [204, 382, 560, 738];
export const SPB_OPEN_ROWS = [119, 165, 211];
export const SPB_OPERATIONS_BANKS = [166, 352, 538];
export const SPB_COORDINATION_BANK = 754;

function team(key: string, name: string, x: number, y: number, w: number, h: number, extra = false) {
  const cy = y + Math.round(h / 2);
  const mid = x + w / 2;
  const seats = block([mid - 72, mid, mid + 72], [cy - 33, cy + 33]);
  if (extra) seats.push({ x: mid + 144, y: cy });
  return work(key, name, rect(x + 5, y + 5, w - 10, h - 10), seats, true);
}

const eastZones = [
  team("engineering", "Инженерная команда", 856, 32, 364, 164),
  team("analytics", "Аналитика", 1220, 32, 340, 164),
  team("experience", "Клиентский опыт", 1560, 32, 360, 164),
  team("platform", "Платформенная команда", 1920, 32, 540, 164, true),
  team("finance", "Финансовые операции", 1440, 286, 270, 176),
  team("partners", "Работа с партнёрами", 1710, 286, 270, 176),
  team("quality", "Контроль качества", 2110, 286, 350, 154),
];

const upperZones = [
  work("open", "Команда цифровых сервисов", rect(28, 38, 823, 212),
    block(SPB_OPEN_BANKS.flatMap((center) => [center - 54, center + 54]), SPB_OPEN_ROWS)),
  ...eastZones,
  work("operations", "Операционная команда", rect(28, 725, 620, 90), [
    ...row(738, ...SPB_OPERATIONS_BANKS), ...row(802, ...SPB_OPERATIONS_BANKS),
    ...row(770, ...SPB_OPERATIONS_BANKS.map((center) => center - 60)),
  ]),
  work("coordination", "Координация офиса", rect(656, 725, 196, 90), [
    ...row(738, SPB_COORDINATION_BANK), ...row(770, SPB_COORDINATION_BANK - 60, SPB_COORDINATION_BANK + 60),
    ...row(802, SPB_COORDINATION_BANK),
  ]),
];

export const westDefaults = { left: 170, right: 546, topSplit: 358, bottomSplit: 358, kitchen: 470, wc: 695, aisle: 390 };
export type WestSettings = typeof westDefaults;
export const westRanges: Record<keyof WestSettings, [number, number]> = {
  left: [90, 220], right: [490, 600], topSplit: [280, 450], bottomSplit: [340, 530],
  kitchen: [410, 535], wc: [660, 760], aisle: [365, 400],
};

export function normalizeWest(input: Partial<WestSettings>): WestSettings {
  const values = { ...westDefaults };
  for (const key of Object.keys(values) as (keyof WestSettings)[]) {
    const [min, max] = westRanges[key];
    const value = input[key];
    if (typeof value === "number" && Number.isFinite(value)) values[key] = Math.max(min, Math.min(max, Math.round(value)));
  }
  values.topSplit = Math.max(values.left + 144, Math.min(values.right - 145, values.topSplit));
  values.bottomSplit = Math.max(values.left + 188, Math.min(values.right - 88, values.bottomSplit));
  return values;
}

export function buildWest(input: WestSettings) {
  const settings = normalizeWest(input);
  const { left, right, topSplit, bottomSplit, kitchen, wc, aisle } = settings;
  const upperRooms = [
    { key: "meeting-1", name: "Тиса малая", rect: rect(left + 4, 454, topSplit - left - 8, 110), capacity: 4, kind: "meeting" },
    { key: "meeting-2", name: "Ива малая", rect: rect(topSplit + 4, 454, right - topSplit - 8, 110), capacity: 4, kind: "meeting" },
    { key: "meeting-3", name: "Кедр", rect: rect(left + 4, 572, bottomSplit - left - 8, 111), capacity: 6, kind: "meeting" },
    { key: "focus", name: "Сосна · на одного", rect: rect(bottomSplit + 4, 572, right - bottomSplit - 8, 111), capacity: 1, kind: "focus" },
    { key: "meeting-4", name: "Берёза", rect: rect(2115, 445, 340, 164), capacity: 6, kind: "meeting" },
    { key: "meeting-5", name: "Липа малая", rect: rect(1905, 619, 190, 195), capacity: 4, kind: "meeting" },
    { key: "meeting-6", name: "Дуб большой", rect: rect(2105, 619, 350, 195), capacity: 10, kind: "meeting" },
  ] as const;

  const upperDepartments = [
    work("research", "Исследования", upperRooms[0].rect, block([left + 60, topSplit - 32], [491, 539]), true),
    work("design", "Дизайн", upperRooms[1].rect, block([topSplit + 36, right - 64], [491, 539]), true),
    work("content", "Редакция", upperRooms[2].rect, block([left + 60, Math.round((left + bottomSplit) / 2) + 14, bottomSplit - 32], [612, 657]), true),
    work("lead", "Координация исследований", upperRooms[3].rect, row(634, Math.round((bottomSplit + right) / 2) - 13), true, "Руководитель команды"),
    work("risk", "Управление рисками", upperRooms[4].rect, block([2210, 2285, 2360], [495, 559]), true),
    work("training", "Обучение сотрудников", upperRooms[5].rect, block([1964, 2036], [690, 754]), true),
    work("development", "Развитие продуктов", upperRooms[6].rect, block([2175, 2245, 2315, 2385], [690, 752]), true),
  ];

  const walls = [
    h(275, 23, 150), h(275, kitchen - 205, kitchen + 74), v(kitchen, 275, aisle), v(kitchen - 105, 275, aisle), h(aisle, 23, 150), h(aisle, kitchen - 205, kitchen + 74),
    v(wc, 286, 355), v(wc, 399, 462), h(286, wc, 856), h(462, wc, 856), v(856, 286, 462),
    h(450, left, right), v(left, 450, 538), v(left, 568, 642), v(left, 676, 687), v(topSplit, 450, 568),
    v(right, 450, 538), v(right, 568, 634), v(right, 668, 687), v(bottomSplit, 568, 687),
    h(568, left, right), h(687, left, right),
    v(710, 610, 687), h(610, 710, 770), h(610, 806, SPB_WEST_EDGE), h(687, 652, SPB_WEST_EDGE),
    v(652, 731, 819),
  ];
  const doors = [
    v(left, 538, 568), v(right, 538, 568), v(left, 642, 676), v(right, 634, 668),
    h(610, 770, 806), v(652, 687, 731), v(wc, 355, 399),
  ];

  const eastWalls = [
    v(856, 32, 196), v(1220, 32, 196), v(1560, 32, 196), v(1920, 32, 196),
    v(856, 462, 490), v(856, 537, 614), v(856, 614, 819),
    v(1050, 286, 462), v(1170, 286, 462), v(1280, 286, 462), h(462, 856, 1280),
    v(1440, 286, 462), v(1710, 286, 462), v(1980, 286, 462), h(462, 1440, 1980),
    h(286, 2110, 2460), h(440, 2110, 2460),
    h(614, 856, 1230), v(1230, 614, 710), h(710, 1230, 1490),
    v(1490, 614, 710), h(614, 1490, 1580), v(1580, 614, 819), v(1900, 614, 819), v(2100, 614, 819),
  ];
  const eastDoors: Segment[] = [];
  function partition(start: number, end: number, line: (a: number, b: number) => Segment, openings: number[], width = 40) {
    for (const x of openings) {
      eastWalls.push(line(start, x));
      eastDoors.push(line(x, x + width));
      start = x + width;
    }
    eastWalls.push(line(start, end));
  }
  partition(856, 2460, (a, b) => h(196, a, b), [896, 1250, 1590, 2025]);
  partition(856, 1280, (a, b) => h(286, a, b), [908, 1090, 1205]);
  partition(1440, 1980, (a, b) => h(286, a, b), [1455, 1725]);
  partition(286, 614, (a, b) => v(2110, a, b), [370, 505]);
  partition(1230, 1490, (a, b) => h(614, a, b), [1320], 80);
  partition(1580, 2460, (a, b) => h(614, a, b), [1645, 1930, 2120]);

  const upperLayout: FloorLayout = {
    outline: rect(22, 31, 2439, 789),
    start: { x: 1360, y: 667 },
    corridors: [rect(856, 196, 1604, 90), rect(1280, 286, 160, 328), rect(1980, 286, 130, 328)],
    areas: [{ kind: "wc", label: "Туалеты", rect: rect(wc, 286, 856 - wc, 176) }],
    walls: [
      h(32, 23, 2460), v(23, 32, 819), h(819, 23, 856), v(2460, 32, 819), h(819, 1580, 2460),
      ...walls, ...eastWalls,
    ],
    obstacles: [
      rect(856, 710, 724, 110), rect(1490, 614, 90, 96), rect(856, 614, 374, 96),
      rect(53, 287, 97, aisle - 299), rect(kitchen - 105, 275, 105, aisle - 275), rect(kitchen + 10, 281, 54, aisle - 287),
      ...SPB_OPEN_BANKS.map((center) => rect(center - 39, 96, 78, 138)),
    ],
    doors: [...doors, ...eastDoors],
  };

  const upperPlaces = [
    { key: "west-kitchen", kind: "kitchen", name: "Кухня у амфитеатра", rect: rect(kitchen + 4, 280, 98, aisle - 285), target: { x: kitchen + 88, y: 335 },
      description: "Небольшая кухня рядом с опенспейсом и залом-амфитеатром.", provisions: "Чай, кофе и питьевая вода. Завтраки доставляют на правую кухню." },
    { key: "east-kitchen", kind: "kitchen", name: "Кухня у лифтов", rect: rect(1585, 619, 310, 195), target: { x: 1670, y: 662 },
      description: "Кухня справа от лифтов. Слева от входа расположена рабочая поверхность с мойкой.", provisions: "Чай, кофе, вода и общая стойка выдачи.",
      breakfast: "По будням в 09:30 · демо-расписание" },
    { key: "massage", kind: "massage", name: "Комната отдыха (массажное кресло)", rect: rect(1055, 291, 110, 166), target: { x: 1110, y: 370 },
      description: "Кресло для короткого перерыва. Пользуйтесь им, когда кресло свободно, и выключайте после сеанса." },
    { key: "amphitheater", kind: "hall", name: "Зал-амфитеатр", rect: rect(30, 280, kitchen - 140, aisle - 285), target: { x: 190, y: 327 },
      description: "Открытый зал со ступенчатой рассадкой для внутренних выступлений и обучения." },
  ] as const;

  return { settings, walls, doors, upperLayout, upperRooms, upperDepartments, upperPlaces };
}

export type WestPlan = ReturnType<typeof buildWest>;
export const defaultWest = buildWest(westDefaults);
const { upperLayout, upperDepartments, upperPlaces } = defaultWest;

const meetingFloorZones = upperZones.map(zone => {
  if (zone.key === "engineering") return { ...zone, seats: block([957, 1030, 1103, 1176], [69, 112, 155]) };
  if (zone.key === "experience") return { ...zone, seats: block([1628, 1686, 1744, 1802, 1860], [91, 150]) };
  return zone;
});
const firstZones = [
  work("manager","Офис руководителя",rect(30,35,245,230),row(160,150),true,"Руководитель офиса"),
  work("spp","СПП · поддержка пользователей",rect(290,35,540,230),block([378,490,602,714],[126,211]),true,"Специалист СПП"),
  work("stp","СТП · техническая поддержка",rect(32,412,265,228),block([103,225],[483,575]),true,"Специалист СТП"),
  work("operators","Обслуживание посетителей",rect(309,412,206,228),row(497,360,450),true,"Операционист"),
];
const firstLayout: FloorLayout = {
  outline: rect(25,30,1240,615), corridors: [], start:{x:675,y:610},
  areas:[{kind:"wc",label:"WC",rect:rect(870,39,85,52)}],
  walls:[h(30,25,1265),v(25,30,645),v(1265,30,645),h(645,25,617),h(645,735,1265),
    v(283,30,275),h(275,25,122),h(275,165,283),v(840,30,275),
    v(1015,30,82),v(1015,124,228),v(1015,271,347),h(166,1015,1265),
    h(347,960,1265),v(960,330,435),v(960,485,645),h(578,960,1265),v(523,410,645)],
  doors:[h(275,122,165),v(1015,228,271),h(645,617,735)],
  obstacles:[rect(534,491,30,130),rect(37,311,40,38)]
};

export function meetingLayout(west: WestPlan): FloorLayout {
  const {left,right,topSplit}=west.settings;
  const outsideIsland=(line:Segment)=>!(line.a.x>=left && line.b.x<=right && line.a.y>=450 && line.b.y<=687 && line.a.y<=687 && line.b.y>=450);
  return {...west.upperLayout,
    walls:[...(west.upperLayout.walls ?? []).filter(outsideIsland),h(450,left,right),v(left,450,687),v(right,450,687),v(topSplit,450,687),
      h(687,left,left+15),h(687,left+57,right-57),h(687,right-15,right)],
    doors:[...(west.upperLayout.doors ?? []).filter(outsideIsland),h(687,left+15,left+57),h(687,right-57,right-15)]};
}
export function meetingBounds(key:string,west:WestPlan) {
  const {left,right,topSplit,kitchen,aisle}=west.settings;
  if(key==="meeting-1") return rect(left+4,454,topSplit-left-8,229);
  if(key==="meeting-2") return rect(topSplit+4,454,right-topSplit-8,229);
  if(key==="amphitheater") return rect(30,280,kitchen-140,aisle-285);
  return west.upperRooms.find(r=>r.key===key)!.rect;
}

export const SPB_FLOORS = [
  { id: "f1", officeId: "spb", level: 1, name: "1 этаж", width: 1290, height: 675, layout: firstLayout, workZones: firstZones },
  { id: "f7", officeId: "spb", level: 8, name: "8 этаж", width: SPB_WIDTH, height: 857, layout: meetingLayout(defaultWest), workZones: meetingFloorZones },
  { id: "f8", officeId: "spb", level: 9, name: "9 этаж", width: SPB_WIDTH, height: 857, layout: upperLayout, workZones: [...upperZones, ...upperDepartments] },
];

export const spbFloor = (id: string) => SPB_FLOORS.find((floor) => floor.id === id);
export const isSpbUpperFloor = (id: string) => id === "f7" || id === "f8";

export const SPB_ROOMS = [
  { id: "spb-1-meeting", floorId: "f1", kind: "meeting" as const, capacity: 4, name: "Переговорная",
    rect: rect(1020,171,240,170), equipment:["whiteboard"], description:"Переговорная первого этажа." },
  ...([
    ["meeting-1","Переговорная большая (левая)",8,["tv","camera"],"ИТИС"],
    ["meeting-2","Переговорная большая (правая)",8,["tv","camera"],"ИТИС"],
    ["amphitheater","Амфитеатр IT офис",15,["projector"],"ИТИС"],
    ["meeting-4","Маленькая переговорная (HR)",4,[],"Офис НКО"],
    ["meeting-5","Маленькая переговорная комната (ресепшн)",4,["whiteboard","tv"],"Офис НКО"],
    ["meeting-6","Большая переговорная комната",8,["tv","camera"],"Офис НКО"],
  ] satisfies [string,string,number,string[],string][]).map(([key,name,capacity,equipment,description])=>({
    id:"spb-7-"+key, floorId:"f7",kind:"meeting" as const,name,capacity,equipment,description,rect:meetingBounds(key,defaultWest)
  })),
];

export const SPB_PLACES: SpbPlace[] = [
  { id: "spb-1-kitchen", floorId: "f1", kind: "kitchen", name: "Кухня первого этажа", rect: rect(1020,35,240,126), target:{x:1065,y:104},
    description: "Кухня рядом с холлом.", provisions: "Чай, кофе, вода и посуда." },
  { id: "spb-1-lounge", floorId: "f1", kind: "lounge", name: "Комната отдыха", rect: rect(965,352,295,220), target:{x:1020,y:455},
    description: "Тихая комната для перерывов с диванами и журнальным столиком." },
  { id: "spb-1-hall", floorId: "f1", kind: "hall", name: "Холл для посетителей", rect: rect(529,416,420,220), target:{x:666,y:518},
    description: "Входная зона и место ожидания. Два рабочих места операционистов находятся слева от входа." },
  ...[7, 8].flatMap((level) => upperPlaces.filter(p=>level!==7 || p.key!=="amphitheater").map(({ key, ...place }) => ({ ...place, id: `spb-${level}-${key}`, floorId: `f${level}` }))),
];
export const spbPlace = (id: string) => SPB_PLACES.find((place) => place.id === id);

export const assignedDepartments: Record<string, string> = {
  "spb-f7-operations": "product", "spb-f7-engineering": "dev", "spb-f7-analytics": "qa",
  "spb-f7-experience": "support", "spb-f7-platform": "marketing", "spb-f7-finance": "finance",
  "spb-f7-partners": "hr", "spb-f7-quality": "compliance", "spb-f7-coordination": "aho",
  "spb-f8-research": "itsupport", "spb-f8-design": "legal", "spb-f8-training": "management",
  "spb-f8-engineering": "devops", "spb-f8-coordination": "infosec",
};
export function spbDepartmentId(floorId: string, key: string) {
  const id = `spb-${floorId}-${key}`;
  return assignedDepartments[id] ?? id;
}
