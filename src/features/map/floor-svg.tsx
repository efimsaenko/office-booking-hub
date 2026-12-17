"use client";

import { Armchair, Coffee, DoorOpen, Library, Printer, Box, Sofa, Footprints, ArrowUpDown, Bath, type LucideIcon } from "lucide-react";
import { createPortal } from "react-dom";
import { useRef, useState } from "react";
import type { AreaKind } from "@/db/schema";
import { initials } from "@/domain/text";
import { PRINTER_STATUSES } from "@/domain/printers";
import type { Point, RoutePlan } from "@/domain/route";
import { MOSCOW_FIXED_SEATS, MOSCOW_HEIGHT, MOSCOW_KITCHEN, MOSCOW_LAYOUT, MOSCOW_LOWER_DOORS, MOSCOW_WIDTH, moscowRoom } from "@/domain/moscow-floor";
import { formatDayShort, formatRange, formatTime } from "@/domain/time";
import type { FloorDrawing } from "@/domain/spb-drawing";
import { SPB_PLACES, spbFloor } from "@/domain/spb-floor";
import type { DepartmentDto, DeskDto, FloorDto, PersonDto, PrinterDto, RoomDto, RoomStatusDto } from "@/lib/types";
import { SpbFloorArt } from "./spb-floor-art";

export type MapSelectionKind = "room" | "person" | "department" | "printer" | "desk" | "kitchen" | "place";
/** Место в опенспейсе сегодня: свободно, моё или занято коллегой. */
export type DeskState = "free" | "mine" | "taken";
export type MapSelection = { kind: MapSelectionKind; id: string } | null;

/** Построенный маршрут «как пройти» к выбранному объекту. */
export interface MapRoute {
  key: string;
  floorId: string;
  plan: RoutePlan;
  steps: string[];
}

export const selectionKey = (sel: NonNullable<MapSelection>) => `${sel.kind}:${sel.id}`;

export interface MapLayers {
  rooms: boolean;
  departments: boolean;
  people: boolean;
  services: boolean;
  desks: boolean;
}

const AREA_ICONS: Record<AreaKind, LucideIcon> = {
  reception: DoorOpen,
  kitchen: Coffee,
  wc: Bath,
  lift: ArrowUpDown,
  stairs: Footprints,
  lounge: Sofa,
  print: Printer,
  library: Library,
  desks: Armchair,
};

const STATUS_COLOR = {
  free: "var(--status-free)",
  soon: "var(--status-soon)",
  busy: "var(--status-busy)",
} as const;

function statusText(status: RoomStatusDto | undefined): string {
  if (!status) return "";
  if (status.state === "busy") return status.busyUntil ? `занята до ${formatTime(status.busyUntil)}` : "занята";
  if (status.state === "soon") return status.freeUntil ? `свободна до ${formatTime(status.freeUntil)}` : "скоро занята";
  return status.freeUntil ? `свободна до ${formatTime(status.freeUntil)}` : "свободна весь день";
}

type Props = {
  week?: {roomId:string|null; start:number; end:number; title:string}[];
  west?: FloorDrawing;
  floor: FloorDto;
  rooms: RoomDto[];
  departments: DepartmentDto[];
  people: PersonDto[];
  printers: PrinterDto[];
  desks: DeskDto[];
  deskStates: Map<string, DeskState>;
  deskOccupants?: ReadonlyMap<string, PersonDto | undefined>;
  statuses: Map<string, RoomStatusDto>;
  layers: MapLayers;
  selection: MapSelection;
  highlightIds: Set<string>;
  meId: string;
  onSelect: (selection: MapSelection) => void;
  /** Особые люди на карте (мой HR): своё кольцо и метка над рабочим местом. */
  specials?: Map<string, MapSpecial>;
  /** Маршрут «как пройти» на этом этаже: от лифтов к цели. */
  route?: Point[];
  planningCounts?: ReadonlyMap<string, number>;
  showEntrances?: boolean;
};

/** Линия маршрута: белая подложка для контраста, «бегущий» фирменный пунктир, старт у лифтов и точка цели. */
function RoutePath({ points, entrance }: { points: Point[]; entrance: boolean }) {
  const line = points.map((p) => `${p.x},${p.y}`).join(" ");
  const start = points[0];
  const end = points[points.length - 1];
  return (
    <g aria-hidden="true" pointerEvents="none" data-testid="map-route">
      <polyline points={line} fill="none" stroke="var(--map-floor)" strokeOpacity={0.9} strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" />
      <polyline points={line} fill="none" stroke="var(--brand)" strokeOpacity={0.25} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
      <polyline
        points={line}
        fill="none"
        stroke="var(--brand-text)"
        strokeWidth={5}
        strokeDasharray="4 12"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="hub-route"
      />
      <g transform={`translate(${start.x} ${start.y})`}>
        <circle r={11} fill="var(--brand-text)" stroke="var(--map-floor)" strokeWidth={3} />
        <rect x={-22} y={-34} width={44} height={17} rx={8.5} fill="var(--map-selected)" />
        <text y={-22} textAnchor="middle" fontSize={10} fontWeight={800} fill="var(--map-floor)">
          {entrance ? "Вход" : "Лифт"}
        </text>
      </g>
      <circle cx={end.x} cy={end.y} r={9} fill="var(--brand-text)" stroke="var(--map-floor)" strokeWidth={3} />
      <circle cx={end.x} cy={end.y} r={14} fill="var(--brand)" className="hub-pulse" />
    </g>
  );
}

export interface MapSpecial {
  kind: string;
  label: string;
  color: string;
}

const NO_SPECIALS = new Map<string, MapSpecial>();

/** Клик после перетаскивания карты — это не выбор объекта (важно на телефоне). */
const DRAG_THRESHOLD_PX = 8;

function activate(handler: () => void) {
  return {
    role: "button" as const,
    tabIndex: 0,
    onClick: (e: React.MouseEvent) => {
      e.stopPropagation();
      handler();
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handler();
      }
    },
  };
}

/** План этажа строится из данных: замена на реальный план — правка геометрии в БД, не кода. */
export function FloorSvg({
  week = [],
  west,
  floor,
  rooms,
  departments,
  people,
  printers,
  desks,
  deskStates,
  deskOccupants,
  statuses,
  layers,
  selection,
  highlightIds,
  meId,
  onSelect,
  specials = NO_SPECIALS,
  route,
  planningCounts,
  showEntrances,
}: Props) {
  const { outline, corridors, areas } = floor.layout;
  const isMoscow = floor.id === "m7";
  const isSpbPlan = Boolean(spbFloor(floor.id));
  const personScale = isMoscow ? 0.52 : floor.id === "f1" ? 0.82 : 1;
  const isSelected = (kind: string, id: string) => selection?.kind === kind && selection.id === id;
  const [hover,setHover] = useState<{id:string; name:string; x:number; y:number} | null>(null);
  const meetings = hover ? week.filter(b => b.roomId === hover.id) : [];
  const pointerDown = useRef<{ x: number; y: number } | null>(null);

  return (
    <>
    <svg
      viewBox={`0 0 ${floor.width} ${floor.height}`}
      className="block h-auto w-full select-none max-md:touch-none"
      role="group"
      aria-label={`План, ${floor.name}`}
      onPointerDown={(e) => {
        pointerDown.current = { x: e.clientX, y: e.clientY };
      }}
      onClickCapture={(e) => {
        const start = pointerDown.current;
        pointerDown.current = null;
        if (e.detail && start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > DRAG_THRESHOLD_PX) {
          e.stopPropagation();
        }
      }}
    >
      {isMoscow ? <>
        <image href="/moscow-office-approved.png" width={MOSCOW_WIDTH} height={MOSCOW_HEIGHT}
          aria-hidden="true" data-testid="moscow-source-plan" />
        <rect x={720} y={80} width={90} height={48} fill="#f6fef7" aria-hidden="true" />
        <g aria-hidden="true" pointerEvents="none">
          {MOSCOW_LOWER_DOORS.map(({ a, b }) => {
            const width = b.x - a.x;
            return <g key={a.x}>
              <rect x={a.x} y={a.y - 2} width={width} height={4} fill="#fbfdfa" />
              <path d={`M ${a.x} ${a.y} v ${width} a ${width} ${width} 0 0 0 ${width} -${width}`} stroke="#395f4e" strokeWidth={0.85} fill="none" />
            </g>;
          })}
        </g>
      </> : isSpbPlan ? <SpbFloorArt west={west} floor={floor} /> : <rect x={outline.x} y={outline.y} width={outline.w} height={outline.h} rx={28} fill="var(--map-floor)" stroke="var(--map-outline)" strokeWidth={4} />}
      {!isSpbPlan && corridors.map((c, i) => (
        <rect key={i} x={c.x} y={c.y} width={c.w} height={c.h} rx={10} fill="var(--map-corridor)" />
      ))}

      {!isSpbPlan && areas.map((a) => {
        const Icon = AREA_ICONS[a.kind];
        const cx = a.rect.x + a.rect.w / 2;
        const cy = a.rect.y + a.rect.h / 2;
        if (a.kind === "desks") {
          // В зоне мест подпись — сверху: середину занимают столы
          return (
            <g key={`${a.kind}-${a.rect.x}-${a.rect.y}`} aria-label={a.label}>
              <rect x={a.rect.x} y={a.rect.y} width={a.rect.w} height={a.rect.h} rx={14} fill="var(--map-area)" />
              <Icon x={a.rect.x + 12} y={a.rect.y + 10} width={16} height={16} color="var(--map-area-ink)" strokeWidth={1.75} />
              <text x={a.rect.x + 32} y={a.rect.y + 23} fontSize={12} fontWeight={700} fill="var(--map-area-ink)">
                {a.label}
              </text>
            </g>
          );
        }
        return (
          <g key={`${a.kind}-${a.rect.x}-${a.rect.y}`} aria-label={a.label}>
            <rect x={a.rect.x} y={a.rect.y} width={a.rect.w} height={a.rect.h} rx={14} fill="var(--map-area)" />
            <Icon x={cx - 10} y={cy - 22} width={20} height={20} color="var(--map-area-ink)" strokeWidth={1.75} />
            <text x={cx} y={cy + 14} textAnchor="middle" fontSize={13} fontWeight={600} fill="var(--map-area-ink)">
              {a.label}
            </text>
          </g>
        );
      })}

      {layers.departments &&
        departments.map((d, index) => {
          const tint = isSpbPlan ? ["#446653","#49695b","#53715e","#405e51","#4c7063"][index%5] : d.color;
          // Нижний ряд занят в три линии. Для подписи используем свободную полосу над столами.
          const label = d.id === "spb-f8-lead" ? "Исследования" : d.shortName;
          const count = people.filter((p) => p.departmentId === d.id).length;
          const labelOffset = d.zone.h < 100 && d.zone.w > 400 ? -13
            : d.zone.h < 130 && count > 1 ? d.zone.h / 2 : 15;
          const selected = isSelected("department", d.id);
          const highlighted = highlightIds.has(d.id);
          return (
            <g key={d.id} id={`map-department-${d.id}`} className="cursor-pointer outline-none" aria-label={`Отдел: ${d.name}`} {...activate(() => onSelect({ kind: "department", id: d.id }))}>
              <rect
                x={d.zone.x + 4}
                y={d.zone.y + 4}
                width={d.zone.w - 8}
                height={d.zone.h - 8}
                rx={20}
                fill={tint}
                fillOpacity={selected || highlighted ? 0.19 : isSpbPlan ? 0.09 : 0.07}
                stroke={tint}
                strokeOpacity={selected ? 0.9 : isSpbPlan ? 0.55 : 0.35}
                strokeWidth={selected ? 3 : 1.5}
                strokeDasharray={selected ? undefined : "6 5"}
                className="transition-[fill-opacity] hover:fill-opacity-[0.14]"
              />
              {/* полное имя — в aria-label группы; короткая подпись только для глаз (WCAG 2.5.3) */}
              {isMoscow && <g transform={`translate(${d.zone.x+d.zone.w/2} ${d.zone.y + 32})`}>
                <rect x={-Math.min(d.zone.w-4,label.length*7+14)/2} y={-9} height={18} rx={8} width={Math.min(d.zone.w-4,label.length*7+14)} fill="white" stroke={tint} strokeOpacity={0.45}/>
                <text y={4} textAnchor="middle" fill="#163f32" fontWeight={750} fontSize={11}>{label}</text>
              </g>}
              {isSpbPlan && <g pointerEvents="none" transform={`translate(${d.zone.x+d.zone.w/2} ${d.zone.y + labelOffset})`}>
                <rect x={-Math.min(d.zone.w-12,label.length*10+22)/2} y={-12} height={24} rx={10} width={Math.min(d.zone.w-12,label.length*10+22)} fill="#ffffff" fillOpacity={0.92}/>
                <text y={6} textAnchor="middle" fill={tint} fontWeight={750} fontSize={Math.min(18,(d.zone.w-20)*1.6/label.length)}>{label}</text>
              </g>}
              {!isMoscow && !isSpbPlan && <text aria-hidden="true" x={d.zone.x + 22} y={d.zone.y + 30} fontSize={15} fontWeight={800} fill={d.color} className="map-dept-text">
                {d.shortName}
                <tspan dx={8} fontSize={11.5} fontWeight={500} fill="var(--map-ink-muted)">
                  {count} чел.
                </tspan>
              </text>}
            </g>
          );
        })}

      {layers.people && isMoscow && MOSCOW_FIXED_SEATS.filter(({ x, y }) => !people.some((p) => p.deskX === x && p.deskY === y)).map(({ x, y }) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y})`} data-fixed-seat="" aria-hidden="true" pointerEvents="none">
          <circle r={5.5} fill="#1d6946" stroke="white" />
          <circle cy={-1.6} r={1.4} fill="white" /><path d="M-2.6 2.4a2.6 2.6 0 0 1 5.2 0" fill="white" />
        </g>
      ))}
      {layers.people &&
        people.map((p) => {
          const selected = isSelected("person", p.id);
          const isMe = p.id === meId;
          const highlighted = highlightIds.has(p.id);
          const special = specials.get(p.id);
          const ringColor = selected ? "var(--map-selected)" : (special?.color ?? (isMe ? "var(--brand)" : "var(--map-floor)"));
          return (
            <g
              key={p.id}
              id={`map-person-${p.id}`}
              transform={`translate(${p.deskX} ${p.deskY}) scale(${personScale})`}
              data-fixed-seat={isMoscow || isSpbPlan ? "" : undefined}
              className="cursor-pointer outline-none"
              aria-label={`${special ? `${special.label}: ` : ""}${p.fullName}, ${p.position}`}
              aria-pressed={selected}
              data-special={special?.kind}
              {...activate(() => onSelect({ kind: "person", id: p.id }))}
            >
              {(selected || highlighted) && <circle r={14} fill={special?.color ?? "var(--brand)"} className="hub-pulse" />}
              {special && <circle r={19} fill={special.color} fillOpacity={0.16} stroke={special.color} strokeOpacity={0.5} strokeWidth={1.5} />}
              {!isSpbPlan && <rect x={-15} y={-2} width={30} height={14} rx={4} fill="var(--map-desk)" />}
              <circle
                r={selected ? 14 : 11.5}
                style={{ fill: `hsl(${p.avatarHue} var(--avatar-bg-s) var(--avatar-bg-l))` }}
                stroke={ringColor}
                strokeWidth={isMe || selected || special ? 3 : 2}
              />
              {special && (
                <g transform="translate(0 -26)" aria-hidden="true">
                  <rect x={-15} y={-7} width={30} height={13} rx={6.5} fill={special.color} />
                  <text y={2.6} textAnchor="middle" fontSize={8} fontWeight={800} fill="#fff">
                    {special.kind === "hrbp" ? "HR" : special.label}
                  </text>
                </g>
              )}
              <text aria-hidden="true" y={3.6} textAnchor="middle" fontSize={selected ? 10 : 8.5} fontWeight={700} style={{ fill: `hsl(${p.avatarHue} var(--avatar-fg-s) var(--avatar-fg-l))` }}>
                {initials(p.fullName)}
              </text>
              <title>{`${p.fullName} — ${p.position}`}</title>
            </g>
          );
        })}

      {layers.rooms &&
        rooms.map((r) => {
          const status = statuses.get(r.id);
          const color = status ? STATUS_COLOR[status.state] : "#bdbdbd";
          const selected = isSelected("room", r.id);
          const highlighted = highlightIds.has(r.id);
          const small = r.rect.w < 150;
          const traced = isMoscow ? moscowRoom(r.id) : undefined;
          const lines: string[] = [];
          for (const word of r.name.split(" ")) {
            const last = lines.length - 1;
            if (last >= 0 && (lines[last].length + 1 + word.length) * 9 < r.rect.w - 24) lines[last] += " " + word;
            else lines.push(word);
          }
          const labelWidth = Math.min(r.rect.w-12,Math.max(...lines.map(line=>line.length))*10+32);
          const labelHeight = lines.length * 19 + 10;
          const cx = r.rect.x + r.rect.w / 2;
          const cy = r.rect.y + r.rect.h / 2;
          const count = planningCounts?.get(r.id) ?? 0;
          return (
            <g
              key={r.id}
              id={`map-room-${r.id}`}
              onMouseEnter={e => setHover({ id:r.id, name:r.name, x:e.clientX + 310 < window.innerWidth ? e.clientX + 16 : Math.max(4,e.clientX - 302), y:Math.max(4,Math.min(window.innerHeight-275,e.clientY+12)) })}
              onMouseLeave={() => setHover(null)} onPointerDown={() => setHover(null)}
              className="cursor-pointer focus-visible:outline focus-visible:outline-2"
              aria-label={`${traced ? r.name : `Переговорка «${r.name}»`}, ${r.capacity} мест, ${statusText(status)}${traced ? `, планёрок: ${count}` : ""}`}
              aria-pressed={selected}
              data-map-room-number={traced?.label}
              {...activate(() => onSelect({ kind: "room", id: r.id }))}
            >
              {!traced && (selected || highlighted) && <circle cx={cx} cy={cy} r={isSpbPlan ? 13 : 34} fill={color} className="hub-pulse" />}
              {traced ? (
                <polygon points={traced.vertices.map(({ x, y }) => `${x},${y}`).join(" ")}
                  fill={selected || highlighted ? color : "transparent"} fillOpacity={0.14}
                  stroke={selected ? "#1259a1" : undefined} strokeWidth={2} className="hover:fill-[#86c69e]/20" />
              ) : <rect
                x={r.rect.x + 4}
                y={r.rect.y + 4}
                width={r.rect.w - 8}
                height={r.rect.h - 8}
                rx={16}
                fill={color}
                fillOpacity={selected ? 0.24 : isSpbPlan ? 0.065 : 0.12}
                stroke={color}
                strokeOpacity={isSpbPlan && !selected && !highlighted ? 0.65 : 1}
                strokeWidth={selected ? 4 : 2}
                className="transition-[fill-opacity] hover:fill-opacity-[0.22]"
              />}
              {traced ? <>
                <circle cx={r.rect.x + 12} cy={r.rect.y + 11} r={4} fill={color} stroke="white" />
                <title>{`${r.name} · ${r.capacity} мест · Планёрок: ${count}`}</title>
              </> : isSpbPlan ? <>
                <g transform={`translate(${cx} ${cy})`} pointerEvents="none">
                  <rect x={-labelWidth/2} y={-labelHeight/2} width={labelWidth} height={labelHeight} rx={12} stroke={color} strokeWidth={2} fill="white" />
                  <circle cx={-labelWidth/2+9} r={4} fill={color}/>
                  <text textAnchor="middle" fontWeight={700} fontSize={16} fill="#133727">{lines.map((line,i)=><tspan key={i} x={5} y={(i-(lines.length-1)/2)*19+5}>{line}</tspan>)}</text>
                </g>
                <title>{`${r.name} · ${r.capacity} мест · ${statusText(status)}`}</title>
              </> : <>
                <text x={cx} y={cy - (small ? 10 : 12)} textAnchor="middle" fontSize={small ? 13 : 17} fontWeight={800} fill="var(--map-ink)">{r.name}</text>
                <text x={cx} y={cy + 6} textAnchor="middle" fontSize={small ? 10.5 : 12} fill="var(--map-ink-muted)">{r.capacity} мест</text>
                <text x={cx} y={cy + (small ? 22 : 25)} textAnchor="middle" fontSize={small ? 10 : 12} fontWeight={700} fill={color}
                  className="map-status-text">{statusText(status)}</text>
              </>}
            </g>
          );
        })}

      {layers.services &&
        printers.map((p) => {
          const selected = isSelected("printer", p.id);
          const status = PRINTER_STATUSES[p.status];
          const PrinterIcon = p.id.endsWith("-3d") ? Box : Printer;
          const dot = STATUS_COLOR[status.tone];
          return (
            <g
              key={p.id}
              id={`map-printer-${p.id}`}
              transform={`translate(${p.x} ${p.y}) scale(${p.id.startsWith("pr-spb8-") ? 1.45 : 1})`}
              className="cursor-pointer outline-none"
              aria-label={`Принтер «${p.name}», ${status.label.toLowerCase()}`}
              {...activate(() => onSelect({ kind: "printer", id: p.id }))}
            >
              {(selected || highlightIds.has(p.id)) && <circle r={24} fill={dot} className="hub-pulse" />}
              <rect x={-16} y={-16} width={32} height={32} rx={10} fill="var(--map-chip)" stroke={selected ? "var(--map-selected)" : "var(--map-outline)"} strokeWidth={selected ? 3 : 1.5} />
              <PrinterIcon x={-9.5} y={-9.5} width={19} height={19} color="var(--map-ink)" strokeWidth={2} />
              <circle cx={13} cy={-13} r={6} fill={dot} stroke="var(--map-chip)" strokeWidth={2} />
              <title>{`${p.name} — ${status.label}`}</title>
            </g>
          );
        })}

      {layers.desks &&
        desks.map((d) => {
          const state = deskStates.get(d.id) ?? "free";
          const selected = isSelected("desk", d.id);
          const fill = state === "mine" ? "var(--brand)" : state === "taken" ? "var(--map-desk-taken)" : "var(--map-chip)";
          const stroke = selected ? "var(--map-selected)" : state === "free" ? "var(--status-free)" : state === "mine" ? "var(--brand-text)" : "var(--map-ink-muted)";
          const label = state === "mine" ? "ваше" : state === "taken" ? "занято" : "свободно";
          return (
            <g
              key={d.id}
              id={`map-desk-${d.id}`}
              transform={`translate(${d.x} ${d.y})`}
              className="cursor-pointer outline-none"
              aria-label={`Место ${d.label}, сегодня ${label}${deskOccupants?.get(d.id) ? `: ${deskOccupants.get(d.id)?.fullName}` : ""}`}
              {...activate(() => onSelect({ kind: "desk", id: d.id }))}
            >
              {isSpbPlan ? <>
                <circle r={16} fill={state === "free" ? "#fff" : "#286042"} stroke={stroke} strokeWidth={selected ? 4 : 2.5} />
                <text y={4.5} textAnchor="middle" fill={state === "free" ? "#116339" : "white"} fontSize={13} fontWeight={750}>{state === "free" ? d.label.slice(-2) : initials(deskOccupants?.get(d.id)?.fullName ?? "Сотрудник")}</text>
              </> : isMoscow ? <>
                <circle r={7} fill={state === "free" ? "#f5fff7" : "#1d6946"} stroke={stroke} strokeWidth={selected ? 2 : 1.4} />
                <text y={2.2} fontSize={5.5} textAnchor="middle" fontWeight={800} fill={state === "free" ? "#195739" : "white"}>
                  {state === "free" ? d.label.slice(-2) : initials(deskOccupants?.get(d.id)?.fullName ?? "Сотрудник")}
                </text>
              </> : <>
              {(selected || highlightIds.has(d.id)) && <circle r={22} fill="var(--brand)" className="hub-pulse" />}
              <rect x={-20} y={-12} width={40} height={20} rx={5} fill={fill} stroke={stroke} strokeWidth={selected ? 3 : 2} />
              <circle cy={14} r={4.5} fill={stroke} />
              <text aria-hidden="true" y={2.5} textAnchor="middle" fontSize={8.5} fontWeight={800} fill={state === "mine" ? "#04140a" : "var(--map-ink)"}>
                {d.label}
              </text>
              </>}
              <title>{`Место ${d.label} — сегодня ${label}`}</title>
            </g>
          );
        })}

      {isSpbPlan && layers.services && SPB_PLACES.filter((place) => place.floorId === floor.id).map((place) => {
        const selected = isSelected("place", place.id);
        const { x, y, w, h } = west?.upperPlaces.find((p) => place.id.endsWith("-" + p.key))?.rect ?? place.rect;
        const Icon = place.kind === "kitchen" ? Coffee : place.kind === "massage" ? Armchair : place.kind === "lounge" ? Sofa : DoorOpen;
        return (
          <g key={place.id} id={`map-place-${place.id}`} aria-label={place.name} aria-pressed={selected}
            className="cursor-pointer focus-visible:outline focus-visible:outline-2"
            {...activate(() => onSelect({ kind: "place", id: place.id }))}>
            <rect x={x} y={y} width={w} height={h} rx={8} fill="#86c69e" fillOpacity={selected ? 0.24 : 0}
              stroke={selected ? "#1259a1" : undefined} strokeWidth={2} className="hover:fill-opacity-[0.20]" />
            <circle cx={x + 14} cy={y + 14} r={11} fill="#fff" stroke="#abd3b6" />
            <Icon x={x + 7} y={y + 7} width={14} height={14} color="#17633d" aria-hidden="true" />
            {place.kind !== "hall" && <g pointerEvents="none" transform={`translate(${x+w/2} ${y+h/2})`}>
              <rect x={-Math.min(64,w/2-3)} width={Math.min(128,w-6)} height={54} y={-27} rx={14} fill="#f3f7f5" stroke="#a9c2b3" />
              <Icon x={-11} y={-22} width={22} height={22} color="#35694f" />
              <text y={18} textAnchor="middle" fontSize={17} fill="#365744" fontWeight={700}>{place.kind === "kitchen" ? "Кухня" : place.kind === "massage" ? "Отдых" : "Отдых"}</text>
            </g>}
            <title>{place.name}</title>
          </g>
        );
      })}
      {isMoscow && (
        <g aria-label="Кухня" aria-pressed={isSelected("kitchen", MOSCOW_KITCHEN.id)}
          className="cursor-pointer rounded focus-visible:outline focus-visible:outline-2"
          {...activate(() => onSelect({ kind: "kitchen", id: MOSCOW_KITCHEN.id }))}>
          <rect x={MOSCOW_KITCHEN.bounds.x} y={MOSCOW_KITCHEN.bounds.y} width={MOSCOW_KITCHEN.bounds.w}
            height={MOSCOW_KITCHEN.bounds.h} fill="transparent" className="hover:fill-[#86c69e]/15" />
        </g>
      )}
      {route && route.length > 1 && <RoutePath points={route} entrance={Boolean(floor.layout.start)} />}
      {isMoscow && showEntrances && (
        <g data-testid="map-doors" pointerEvents="none" aria-hidden="true">
          {MOSCOW_LAYOUT.doors?.map(({ a, b }, i) => {
            const added = a.x === MOSCOW_KITCHEN.door.a.x && a.y === MOSCOW_KITCHEN.door.a.y;
            return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={added ? "#b45309" : "#1263ad"}
              strokeWidth={4} strokeLinecap="round" data-door-source={added ? "added" : "reference"} />;
          })}
          <text x={223} y={58} fill="#124b83" fontSize={12} fontWeight={800} textAnchor="middle">Старт</text>
        </g>
      )}
    </svg>
    {hover && createPortal(<div role="tooltip" className="pointer-events-none fixed z-[80] w-72 rounded-2xl border bg-popover p-4 text-sm text-popover-foreground shadow-xl" style={{left:hover.x,top:hover.y}}>
      <strong>{hover.name}</strong><p className="mb-2 text-xs text-muted-foreground">Брони на эту неделю · пн–вс</p>
      {!meetings.length && <p>Встреч нет</p>}
      {meetings.slice(0,8).map((b,i) => <div key={i} className="truncate py-0.5 text-xs"><b>{formatDayShort(b.start)} · {formatRange(b.start,b.end)}</b> {b.title}</div>)}
      {meetings.length > 8 && <p>Ещё {meetings.length - 8} · откройте расписание</p>}
    </div>,document.body)}
    </>
  );
}
