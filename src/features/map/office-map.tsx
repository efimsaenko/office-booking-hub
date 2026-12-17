"use client";

import { ArrowDown, ArrowLeft, Layers, Maximize2, Minus, Plus, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { TransformComponent, TransformWrapper, type ReactZoomPanPinchRef } from "react-zoom-pan-pinch";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { BookingDto, FloorDto, RoomStatusDto } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useWestMap } from "./use-office-plan";
import { useOffice } from "@/features/shell/office-context";
import { toast } from "sonner";
import { describeRoute, planRoute } from "@/domain/route";
import { countMapPlannings } from "@/domain/map-plannings";
import { MOSCOW_KITCHEN, moscowOpenSeat, moscowRoom } from "@/domain/moscow-floor";
import { isSpbUpperFloor, spbFloor, spbPlace } from "@/domain/spb-floor";
import type { DeskBookingDto } from "@/lib/types";
import { FloorSvg, selectionKey, type DeskState, type MapLayers, type MapRoute, type MapSelection, type MapSpecial } from "./floor-svg";
import { MapPanel, SelectionDetails } from "./map-panel";

const STATUS_POLL_MS = 30_000;
// Отступы контента внутри зоны масштабирования (px-2 / pt-16) — нужны для точного наведения.
const CONTENT_PAD_X = 8;
const CONTENT_PAD_TOP = 64;

const ANIMATION_MS = 400;
/** Цвет «моего HR» на карте — розовый, как у отдела HR, но насыщеннее. */
const HR_COLOR = "#db2777";
const moscowDefaultLayers: MapLayers = { rooms: true, departments: true, people: true, services: true, desks: true };

const LAYER_LABELS = [
  ["rooms", "Переговорки"],
  ["departments", "Отделы"],
  ["people", "Люди"],
  ["services", "Принтеры"],
  ["desks", "Места"],
] as const;

type Props = {
  week: Pick<BookingDto,"roomId"|"start"|"end"|"title">[];
  statuses: RoomStatusDto[];
  todayBookings: BookingDto[];
  plannings: BookingDto[];
  planningFrom: number;
  planningUntil: number;
  activities: Record<string, ReactNode>;
  personal: BookingDto[];
  myContacts: { role: string; employeeId: string }[];
  /** Брони мест в опенспейсе на сегодня — для слоя «Места». */
  deskBookings: DeskBookingDto[];
  initialFocus: string | null;
  initialLayer: string | null;
  /** Ссылка вида /map?focus=room:x&route=1 (из напоминания) — сразу с маршрутом. */
  initialRoute?: boolean;
};

function parseFocus(value: string | null): MapSelection {
  if (!value) return null;
  const [kind, id] = value.split(":");
  if (kind === "kitchen" && id === MOSCOW_KITCHEN.id) return { kind, id };
  if (kind === "place" && id && spbPlace(id)) return { kind, id };
  if ((kind === "room" || kind === "person" || kind === "department" || kind === "printer" || kind === "desk") && id) return { kind, id };
  return null;
}

function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}


export function OfficeMap({ week, statuses: initialStatuses, todayBookings, plannings, planningFrom, planningUntil, personal, activities, myContacts, deskBookings, initialFocus, initialLayer, initialRoute = false }: Props) {
  const office = useOffice();
  const { me, activeOffice, officeFloors, officeOf, offices, myHr } = office;
  const { plans, printers, desks, floors, rooms, departments, people, roomsById, peopleById, departmentsById } = useWestMap(office);
  const desksById = useMemo(() => new Map(desks.map(d => [d.id,d])), [desks]);
  const printersById = useMemo(() => new Map(printers.map(p => [p.id,p])), [printers]);
  const deskStates = useMemo(
    () => new Map<string, DeskState>(deskBookings.map((b) => [b.deskId, b.employeeId === me.id ? "mine" : "taken"])),
    [deskBookings, me.id],
  );
  // Свой HR всегда заметен на карте — особым цветом и меткой «HR»
  const specials = useMemo(
    () =>
      new Map<string, MapSpecial>(
        myHr && myHr.id !== me.id ? [[myHr.id, { kind: "hrbp", label: "Мой HR", color: HR_COLOR }]] : [],
      ),
    [myHr, me.id],
  );
  const isPhone = useMediaQuery("(max-width: 767px)");
  const isCompact = useMediaQuery("(max-width: 1279px)");
  const transform = useRef<ReactZoomPanPinchRef>(null);
  const [{ statuses, statusTime }, setStatusSnapshot] = useState({ statuses: initialStatuses, statusTime: planningFrom });
  const [selection, setSelection] = useState<MapSelection>(() => parseFocus(initialFocus));
  const [standardLayers, setStandardLayers] = useState<MapLayers>(() =>
    initialLayer === "rooms"
      ? { rooms: true, departments: false, people: false, services: false, desks: false }
      : { rooms: true, departments: true, people: true, services: true, desks: true },
  );
  const [moscowLayers, setMoscowLayers] = useState<MapLayers>(() => ({
    ...moscowDefaultLayers,
  }));
  const [highlightIds, setHighlightIds] = useState<Set<string>>(new Set());
  const [route, setRoute] = useState<MapRoute | null>(null);

  const floorOf = useCallback(
    (sel: MapSelection): string | null => {
      if (!sel) return null;
      if (sel.kind === "kitchen") return "m7";
      if (sel.kind === "place") return spbPlace(sel.id)?.floorId ?? null;
      if (sel.kind === "room") return roomsById.get(sel.id)?.floorId ?? null;
      if (sel.kind === "person") return peopleById.get(sel.id)?.floorId ?? null;
      if (sel.kind === "printer") return printersById.get(sel.id)?.floorId ?? null;
      if (sel.kind === "desk") return desksById.get(sel.id)?.floorId ?? null;
      return departmentsById.get(sel.id)?.floorId ?? null;
    },
    [roomsById, peopleById, departmentsById, printersById, desksById],
  );
  const homeFloorId = officeOf(me.floorId) === activeOffice.id ? me.floorId : (officeFloors[0]?.id ?? me.floorId);
  const [floorId, setFloorId] = useState<string>(() => floorOf(parseFocus(initialFocus)) ?? homeFloorId);
  const floor = floors.find((f) => f.id === floorId) ?? floors[0];
  const isMoscow = floor.id === "m7";
  const isSpbPlan = Boolean(spbFloor(floor.id));
  const widePlan = isSpbUpperFloor(floor.id);
  const west = plans.get(floor.id);
  const layerLabels = LAYER_LABELS.map(([key, label]) => [key, isSpbPlan && key === "services" ? "Объекты" : label] as const);
  const layers = isMoscow ? moscowLayers : standardLayers;
  const setLayers = isMoscow ? setMoscowLayers : setStandardLayers;
  const mapRooms = rooms.filter((r) => r.floorId === floor.id && r.isActive && (floor.id !== "m7" || moscowRoom(r.id)));
  if (isMoscow) mapRooms.sort((a, b) => (moscowRoom(a.id)?.label ?? a.name).localeCompare(moscowRoom(b.id)?.label ?? b.name, "ru"));
  const planningCounts = isMoscow ? countMapPlannings(plannings, mapRooms.map((r) => r.id), planningFrom, planningUntil) : undefined;
  const planningTotal = planningCounts ? [...planningCounts.values()].reduce((total, count) => total + count, 0) : 0;
  const canRoute = !isMoscow || (selection?.kind !== "room" || Boolean(moscowRoom(selection.id)))
    && (selection?.kind !== "desk" || Boolean(moscowOpenSeat(selection.id)));
  const shownFloors = floors.filter((f) => f.officeId === floor.officeId);
  const shownCity = offices.find((o) => o.id === floor.officeId)?.shortName ?? "";
  const statusMap = useMemo(() => new Map((planningFrom >= statusTime ? initialStatuses : statuses).map((s) => [s.roomId, s])), [statuses, initialStatuses, planningFrom, statusTime]);

  useEffect(() => {
    const timer = window.setInterval(async () => {
      try {
        const response = await fetch("/api/status", { cache: "no-store" });
        if (response.ok) setStatusSnapshot({ statuses: (await response.json()) as RoomStatusDto[], statusTime: Date.now() });
      } catch {
        // сеть мигнула — покажем статусы при следующем опросе
      }
    }, STATUS_POLL_MS);
    return () => window.clearInterval(timer);
  }, []);

  const zoomToPoint = useCallback(
    (target: { x: number; y: number }, scale: number, targetFloor: FloorDto, anchorY = 0.5) => {
      if (!isPhone) return;
      const api = transform.current;
      const wrapper = api?.instance.wrapperComponent;
      if (!api || !wrapper) return;
      const { width, height } = wrapper.getBoundingClientRect();
      const unit = (width - 2 * CONTENT_PAD_X) / targetFloor.width;
      const px = CONTENT_PAD_X + target.x * unit;
      const py = CONTENT_PAD_TOP + target.y * unit;
      api.setTransform(width / 2 - px * scale, height * anchorY - py * scale, scale, ANIMATION_MS, "easeOut");
    },
    [isPhone],
  );

  const targetOf = useCallback(
    (sel: NonNullable<MapSelection>): { x: number; y: number; scale: number } | null => {
      if (sel.kind === "kitchen") {
        return { ...MOSCOW_KITCHEN.target, scale: 2.4 };
      }
      if (sel.kind === "place") {
        const place = spbPlace(sel.id);
        const custom = place && plans.get(place.floorId)?.upperPlaces.find(p => place.id.endsWith("-" + p.key));
        return place ? { ...(custom ?? place).target, scale: 2.6 } : null;
      }
      if (sel.kind === "room") {
        const r = roomsById.get(sel.id);
        if (r?.floorId === "m7") {
          const target = moscowRoom(r.id)?.target;
          return target ? { ...target, scale: isPhone ? 2.8 : 1.9 } : null;
        }
        return r ? { x: r.rect.x + r.rect.w / 2, y: r.rect.y + r.rect.h / 2, scale: isPhone ? 2.8 : 1.9 } : null;
      }
      if (sel.kind === "person") {
        const p = peopleById.get(sel.id);
        return p ? { x: p.deskX, y: p.deskY, scale: isPhone ? 3.4 : 2.6 } : null;
      }
      if (sel.kind === "printer") {
        const p = printersById.get(sel.id);
        return p ? { x: p.x, y: p.y, scale: isPhone ? 3.2 : 2.4 } : null;
      }
      if (sel.kind === "desk") {
        const desk = desksById.get(sel.id);
        if (desk?.floorId === "m7" && !moscowOpenSeat(desk.id)) return null;
        return desk ? { x: desk.x, y: desk.y, scale: isPhone ? 3.2 : 2.4 } : null;
      }
      const d = departmentsById.get(sel.id);
      return d ? { x: d.zone.x + d.zone.w / 2, y: d.zone.y + d.zone.h / 2, scale: isPhone ? 2.4 : 1.6 } : null;
    },
    [roomsById, peopleById, departmentsById, printersById, desksById, isPhone, plans],
  );

  /** При открытии и смене этажа показываем план целиком. */
  const showOverview = useCallback(
    (targetFloor: FloorDto) => {
      if (isPhone && targetFloor) transform.current?.resetTransform(ANIMATION_MS);
    },
    [isPhone],
  );

  const labelOf = useCallback(
    (sel: NonNullable<MapSelection>): string => {
      if (sel.kind === "kitchen") return "кухня";
      if (sel.kind === "place") return spbPlace(sel.id)?.name ?? "";
      if (sel.kind === "room") {
        const name = `«${roomsById.get(sel.id)?.name ?? ""}»`;
        const room = moscowRoom(sel.id);
        return room ? room.name : name;
      }
      if (sel.kind === "person") return peopleById.get(sel.id)?.fullName ?? "";
      if (sel.kind === "printer") return printersById.get(sel.id)?.name ?? "";
      if (sel.kind === "desk") return `место ${desksById.get(sel.id)?.label ?? ""}`;
      return departmentsById.get(sel.id)?.name ?? "";
    },
    [roomsById, peopleById, printersById, desksById, departmentsById],
  );

  /** Маршрут от лифтов к объекту: линия на плане, шаги словами и приближение ко всему пути. */
  const showRoute = useCallback(
    (sel: NonNullable<MapSelection>) => {
      const target = targetOf(sel);
      const targetFloor = floors.find((f) => f.id === floorOf(sel));
      if (!target || !targetFloor) return;
      const floorRooms = rooms.filter((r) => r.floorId === targetFloor.id && r.isActive);
      const plan = planRoute(targetFloor, floorRooms, { x: target.x, y: target.y, roomId: sel.kind === "room" ? sel.id : undefined });
      if (!plan) {
        toast.error("Не получилось проложить маршрут по плану этажа");
        return;
      }
      setRoute({ key: selectionKey(sel), floorId: targetFloor.id, plan, steps: describeRoute(plan.points, labelOf(sel), Boolean(targetFloor.layout.start)) });
      window.history.replaceState(null, "", `/map?focus=${sel.kind}:${sel.id}&route=1`);
      if (!isPhone) return;
      const xs = plan.points.map((p) => p.x);
      const ys = plan.points.map((p) => p.y);
      const fit = () => {
        const wrapper = transform.current?.instance.wrapperComponent;
        if (!wrapper) return;
        const { width, height } = wrapper.getBoundingClientRect();
        const unit = (width - 2 * CONTENT_PAD_X) / targetFloor.width;
        const spanX = (Math.max(...xs) - Math.min(...xs)) * unit + 80;
        const spanY = (Math.max(...ys) - Math.min(...ys)) * unit + 80;
        const scale = Math.min(3, Math.max(1, Math.min((width * 0.9) / spanX, height * 0.5 / spanY)));
        const middle = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
        zoomToPoint(middle, scale, targetFloor, 0.3);
      };
      if (targetFloor.id !== floorId) {
        setFloorId(targetFloor.id);
        window.setTimeout(fit, 80);
      } else {
        fit();
      }
    },
    [targetOf, floors, floorOf, rooms, labelOf, isPhone, zoomToPoint, floorId],
  );

  /** Применить фокус: этаж, слои, приближение. Не трогает историю браузера. */
  const apply = useCallback(
    (sel: MapSelection) => {
      setSelection(sel);
      setHighlightIds(new Set());
      setRoute((current) => (current && sel && current.key === selectionKey(sel) ? current : null));
      const targetFloorId = sel ? floorOf(sel) : null;
      const targetFloor = floors.find((f) => f.id === (targetFloorId ?? floorId)) ?? floor;
      const setTargetLayers = targetFloor.id === "m7" ? setMoscowLayers : setStandardLayers;
      if (sel && (sel.kind === "person" || sel.kind === "department")) {
        setTargetLayers((l) => ({ ...l, people: true, departments: true }));
      }
      if (sel?.kind === "printer" || sel?.kind === "place") setTargetLayers((l) => ({ ...l, services: true }));
      if (sel?.kind === "desk") setTargetLayers((l) => ({ ...l, desks: true }));
      if (sel?.kind === "room") setTargetLayers((l) => ({ ...l, rooms: true }));
      const run = () => {
        const target = sel ? targetOf(sel) : null;
        if (target) zoomToPoint(target, target.scale, targetFloor, isCompact ? 0.3 : 0.5);
        else showOverview(targetFloor);
      };
      if (targetFloorId && targetFloorId !== floorId) {
        setFloorId(targetFloorId);
        window.setTimeout(run, 80);
      } else {
        run();
      }
    },
    [floorOf, floors, floorId, floor, targetOf, zoomToPoint, showOverview, isCompact],
  );

  /** Выбор объекта меняет ссылку, сохраняя один шаг карты в истории. */
  const focus = useCallback(
    (sel: MapSelection) => {
      window.history.replaceState(null, "", sel ? `/map?focus=${sel.kind}:${sel.id}` : "/map");
      apply(sel);
    },
    [apply],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && selection) focus(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [focus, selection]);

  // Первый показ: ссылка с фокусом — к объекту, иначе общий вид.
  const initialised = useRef(false);
  useEffect(() => {
    if (initialised.current) return;
    // Флаг ставим внутри таймера: после гидратации медиазапрос может смениться (телефон),
    // и эффект перезапустится с правильным масштабом.
    const timer = window.setTimeout(() => {
      initialised.current = true;
      const initial = parseFocus(initialFocus);
      const target = initial ? targetOf(initial) : null;
      if (initial && initialRoute) showRoute(initial);
      else if (target) zoomToPoint(target, target.scale, floor, isCompact ? 0.3 : 0.5);
      else if (isPhone) showOverview(floor);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [initialFocus, initialRoute, showRoute, targetOf, zoomToPoint, showOverview, floor, isPhone, isCompact]);

  const changeFloor = (id: string) => {
    const next = floors.find((f) => f.id === id);
    if (!next || next.id === floorId) return;
    if (isSpbPlan || spbFloor(next.id)) {
      setSelection(null);
      setRoute(null);
      setHighlightIds(new Set());
      window.history.replaceState(null, "", "/map");
    }
    setFloorId(id);
    window.setTimeout(() => showOverview(next), 50);
  };

  const selectedRoute = route && selection && route.key === selectionKey(selection) ? route : null;
  const routeToSelection = () => {
    if (selection) showRoute(selection);
  };
  const clearRoute = () => {
    setRoute(null);
    if (selection) window.history.replaceState(null, "", `/map?focus=${selection.kind}:${selection.id}`);
  };

  // На телефоне поиск и «Где мой HR?» — под картой: после выбора прокручиваем к карте, чтобы был виден результат.
  const mapBox = useRef<HTMLDivElement>(null);
  const detailBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!widePlan || isCompact || !selection || !mapBox.current) return;
    const bounds = mapBox.current.getBoundingClientRect();
    if (bounds.top < 64 || bounds.bottom > window.innerHeight - 190) {
      mapBox.current.scrollIntoView({ block: "start",behavior:"instant" });
    }
  }, [widePlan, isCompact, selection]);

  const revealMap = () => {
    if (isCompact || widePlan) mapBox.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const focusFromPanel = (sel: MapSelection) => {
    focus(sel);
    revealMap();
  };
  const focusFromMap = (sel: MapSelection) => {
    focus(sel);
    if (isMoscow && isCompact && sel) {
      requestAnimationFrame(() => detailBox.current?.scrollIntoView({ block: "start" }));
    }
  };
  const highlightFromPanel = (ids: Set<string>) => {
    setHighlightIds(ids);
    revealMap();
  };

  const plan = (
    <div className="w-full px-2 pt-16 pb-12 max-md:pb-20">
      <FloorSvg
        week={week}
        west={west}
        floor={floor}
        rooms={mapRooms}
        planningCounts={planningCounts}
        departments={departments.filter((d) => d.floorId === floor.id)}
        people={people.filter((p) => p.floorId === floor.id)}
        printers={printers.filter((p) => p.floorId === floor.id)}
        desks={desks.filter((d) => d.floorId === floor.id && d.isActive && (!isMoscow || moscowOpenSeat(d.id)))}
        deskStates={deskStates}
        deskOccupants={new Map(deskBookings.map((booking) => [booking.deskId, peopleById.get(booking.employeeId)]))}
        statuses={statusMap}
        layers={layers}
        selection={selection}
        highlightIds={highlightIds}
        meId={me.id}
        onSelect={focusFromMap}
        specials={specials}
        route={route?.floorId === floor.id ? route.plan.points : undefined}
        showEntrances={false}
      />
    </div>
  );
  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 xl:col-span-full">
        <Button asChild size="sm" variant="outline"><Link href="/"><ArrowLeft /> На главную</Link></Button>
        {west && <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline"><a href="#spb-activities" onClick={()=>selection && focus(null)}>Активности <ArrowDown /></a></Button>
        </div>}
        {isMoscow && <div className="flex flex-wrap gap-2">
          <Button asChild size="sm"><Link href="/desks?office=msk">Опенспейс · забронировать место</Link></Button>
          <Button asChild size="sm" variant="outline"><a href="#moscow-activities" onClick={() => selection && focus(null)}>Активности <ArrowDown /></a></Button>
        </div>}
      </div>
      {planningCounts && <p role="status" aria-label="Планёрки на карте" className="text-sm text-muted-foreground">
        Планёрки на 14 дней · {planningTotal}
      </p>}
      <div className={cn("grid grid-cols-1 items-start gap-4", !widePlan && (!isMoscow || selection) && "xl:grid-cols-[minmax(0,1fr)_350px]")}>
      <div className={cn("min-w-0", isMoscow && selection && "order-2 xl:order-1")}>
      <div
        ref={mapBox}
        className="relative min-w-0 scroll-mt-20 overflow-hidden rounded-[1.75rem] border bg-surface max-md:h-[var(--mobile-map-height)] xl:self-start"
        style={{"--mobile-map-height":`calc(140px + (100vw - 50px) * ${floor.height/floor.width})`} as React.CSSProperties}
        data-testid="office-map"
      >
        <div className="absolute top-3 right-3 left-3 z-10 flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1 overflow-x-auto rounded-full border bg-card/95 p-1 shadow-sm backdrop-blur">
            <span className="shrink-0 px-2 text-xs font-bold text-muted-foreground" data-testid="map-city">{shownCity}</span>
            {shownFloors.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-label={f.name}
                onClick={() => changeFloor(f.id)}
                aria-pressed={f.id === floorId}
                className={cn(
                  "shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors",
                  f.id === floorId ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {f.name}
                {f.id === me.floorId && (
                  <span className={cn("ml-1 text-[10px]", f.id === floorId ? "text-background/80" : "text-brand-text")}>• вы</span>
                )}
              </button>
            ))}
          </div>

          {/* Пять слоёв кнопками помещаются рядом с этажами только на очень широком экране, иначе — меню */}
          <div className="hidden items-center gap-1 rounded-full border bg-card/95 p-1 shadow-sm backdrop-blur 2xl:flex">
            <Layers className="mx-1.5 size-4 text-muted-foreground" aria-hidden="true" />
            {layerLabels.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={layers[key]}
                onClick={() => setLayers((l) => ({ ...l, [key]: !l[key] }))}
                className={cn(
                  "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                  layers[key] ? "bg-brand-soft text-brand-text" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="shrink-0 bg-card/95 shadow-sm 2xl:hidden" aria-label="Слои карты">
                <Layers />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {layerLabels.map(([key, label]) => (
                <DropdownMenuCheckboxItem
                  key={key}
                  checked={layers[key]}
                  onCheckedChange={(checked) => setLayers((l) => ({ ...l, [key]: Boolean(checked) }))}
                >
                  {label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {isPhone ? <TransformWrapper key={floor.id}
          ref={transform}
          minScale={1}
          maxScale={8}
          initialScale={1}
          limitToBounds
          wheel={{ step: 0.15 }}
          doubleClick={{ disabled: true }}
          panning={{ velocityDisabled: true }}
        >
          <TransformComponent wrapperStyle={{ width: "100%", height: "100%" }} contentStyle={{ width: "100%" }}>
            {plan}
          </TransformComponent>
        </TransformWrapper> : plan}

        <div className="absolute bottom-3 left-3 z-10 hidden flex-wrap items-center gap-3 rounded-full border bg-card/95 px-4 py-2 text-xs font-medium shadow-sm backdrop-blur sm:flex">
          <Legend />
        </div>
        {isPhone && <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1 rounded-2xl border bg-card/95 p-1 shadow-sm backdrop-blur">
          <Button variant="ghost" size="icon" onClick={() => transform.current?.zoomIn(0.5)} aria-label="Приблизить"><Plus /></Button>
          <Button variant="ghost" size="icon" onClick={() => transform.current?.zoomOut(0.5)} aria-label="Отдалить"><Minus /></Button>
          <Button variant="ghost" size="sm" onClick={() => transform.current?.resetTransform(ANIMATION_MS)} aria-label="Весь этаж"><Maximize2 /> Весь этаж</Button>
        </div>}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-xs font-medium text-muted-foreground sm:hidden">
        <Legend />
      </div>
      </div>
      <div ref={detailBox} className={cn("min-w-0 scroll-mt-24", isMoscow && selection && "order-1 xl:order-2")}>
        <MapPanel
          selection={selection}
          floorId={floor.id}
          now={statusTime}
          statuses={statusMap}
          personal={personal} todayBookings={todayBookings}
          plannings={plannings}
          myContacts={myContacts}
          onFocus={focusFromPanel}
          onHighlight={highlightFromPanel}
          deskBookings={deskBookings}
          route={selectedRoute}
          onRoute={canRoute ? routeToSelection : undefined}
          onClearRoute={clearRoute}
          onClearSelection={() => focus(null)}
          showSelection={isMoscow || !isCompact}
        />
      </div>
      </div>
      {activities[floor.officeId]}

      {!isMoscow && isCompact && selection && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Подробности на карте"
          className="fixed inset-x-0 bottom-0 z-40 max-h-[56dvh] overflow-y-auto rounded-t-[1.75rem] border-t bg-card px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-16px_48px_-16px_rgb(0_0_0/0.3)] animate-in slide-in-from-bottom-8 xl:hidden"
        >
          <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-border" aria-hidden="true" />
          <div className="mb-3 flex items-center justify-between">
            <Button asChild variant="ghost" size="sm" className="-ml-2"><Link href="/"><ArrowLeft /> На главную</Link></Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Закрыть"
              onClick={() => focus(null)}
            >
              <X />
            </Button>
          </div>
          <SelectionDetails
            selection={selection}
            floorId={floor.id}
            now={statusTime}
            statuses={statusMap}
            personal={personal} todayBookings={todayBookings}
            plannings={plannings}
            myContacts={myContacts}
            onFocus={focus}
            onHighlight={setHighlightIds}
            deskBookings={deskBookings}
            compact
            route={selectedRoute}
            onRoute={canRoute ? routeToSelection : undefined}
            onClearRoute={clearRoute}
          />
        </div>
      )}
    </div>
  );
}

function Legend() {
  return (
    <>
      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-free" /> свободна</span>
      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-soon" /> скоро встреча</span>
      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-busy" /> занята</span>
      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full ring-2 ring-brand" /> вы</span>
      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full ring-2 ring-[#db2777]" /> мой HR</span>
    </>
  );
}

