import { useId } from "react";
import { defaultWest, rectMiddle, type WestPlan } from "@/domain/spb-floor";
import { floorDrawing, horizontal, lengthOf, type FloorDrawing, type PlanBlock } from "@/domain/spb-drawing";
import type { FloorDto } from "@/lib/types";
import { Amphitheater, Cabinet, Chair, Door, Monitor, OpenOffice, SouthOffices, WestKitchen } from "./spb-west-wing";
const ink = "#274733";
function FurnitureDesk({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x} ${y})`} stroke={ink} strokeWidth={1.2}>
    <rect x={-23} y={-21} width={46} height={27} rx={2} fill="#eaf3eb" />
    <rect x={-11} y={-17} width={22} height={6} rx={1} fill="#9ab4a5" />
    <path d="M0 -11v5m-6 0h12" fill="none" />
    <rect x={-8} y={-6} width={16} height={4} rx={1} fill="#cedcd2" strokeWidth={0.7} />
    <rect x={-9} y={1} width={18} height={14} rx={5} fill="#f3f8f4" />
  </g>;
}

function Table({ x, y, width = 90, height = 62 }: { x: number; y: number; width?: number; height?: number }) {
  return <g transform={`translate(${x} ${y})`} stroke={ink} strokeWidth={1.5} fill="#e7f1e9">
    <rect x={-width / 2} y={-height / 2} width={width} height={height} rx={8} />
    {[[-width / 2 - 13, 0], [width / 2 + 13, 0], [0, -height / 2 - 13], [0, height / 2 + 13]].map(([cx, cy]) =>
      <rect key={`${cx}/${cy}`} x={cx - 9} y={cy - 9} width={18} height={18} rx={4} />)}
  </g>;
}

function Sofa({ x, y, width }: { x: number; y: number; width: number }) {
  return <g transform={`translate(${x} ${y})`} stroke={ink} strokeWidth={1.3} fill="#dbe9df">
    <rect width={width} height={28} rx={6} /><rect x={6} y={4} width={width - 12} height={7} rx={3} />
    <path d={`M${width / 2} 11v16`} />
  </g>;
}


function Furnish({ block, plan }: { block: PlanBlock; plan: WestPlan }) {
  const { id, base: r, seats, capacity } = block;
  const { x, y } = rectMiddle(r);
  if (id === "open") return <OpenOffice />;
  if (id === "amphitheater") return <Amphitheater plan={plan} />;
  if (id === "west-kitchen") return <WestKitchen plan={plan} />;
  if (["operations", "coordination", "wardrobe"].includes(id)) return <SouthOffices id={id} />;
  if (id === "wc" || id === "lift") return <text x={x} y={y + 8} fontSize={23} fontWeight={700} textAnchor="middle" fill="#58645d">{id === "wc" ? "WC" : "Вход / лифты"}</text>;
  if (id === "massage") return null;
  if (id === "storage") return <><Cabinet x={880} y={349} /><Cabinet x={1000} y={349} /><Sofa x={918} y={415} width={76} /></>;
  if (id === "closet") return <g fill="none" stroke={ink} strokeWidth={1.6}>
    {[345, 383, 421].map(t => <path key={t} transform={`translate(1225 ${t})`} d="M-3 4a4 4 0 1 1 5 3l-2 2v3L-24 22H24L0 12" />)}
  </g>;
  if (id === "kitchen" || id === "east-kitchen") return <>
    <g transform={`translate(${r.x + 12} ${r.y + 14}) scale(1 ${id==="kitchen" ? 0.62 : 1})`} stroke={ink} strokeWidth={1.5} fill="#e8f1e9">
      <rect width={36} height={166} rx={3} />
      {[0, 41, 82, 123].map(t => <rect key={t} x={5} y={t + 6} width={26} height={28} rx={4} />)}
      <path d="M18 1v15h6M10 100h16M10 105h16" fill="none" />
      <circle cx={12} cy={58} r={5} /><circle cx={24} cy={64} r={4} />
    </g>
    {(id === "kitchen" ? [x+22] : [1678, 1762, 1846]).map(cx => <Table key={cx} x={cx} y={y + 19} width={51} height={48} />)}
  </>;
  if (id === "lounge") return <><Sofa x={r.x+28} y={r.y+28} width={130} /><Sofa x={r.x+28} y={r.y+161} width={130} /><rect x={r.x+52} y={r.y+92} width={83} height={36} rx={9} fill="#e8f1e9" stroke={ink} /></>;
  if (id === "hall") return <><g transform="translate(561 493) rotate(90)"><Sofa x={0} y={0} width={125} /></g><text x={675} y={624} textAnchor="middle" fill="#596560" fontWeight={700} fontSize={20}>Вход</text></>;
  if (seats) return <>
    {seats.map(p => <FurnitureDesk key={p.x + "/" + p.y} {...p} />)}
    {seats.length < 10 && r.w >= 300 && r.h >= 150 && <Cabinet x={r.x + r.w - 39} y={y - 39} />}
    {id === "operators" && <rect x={r.x+24} y={r.y+r.h-64} width={r.w-48} height={36} fill="#e7f1e9" stroke={ink} />}
  </>;
  if (capacity === 1) return <g transform={`translate(${x} ${y})`}>
    <rect x={-29} y={-25} width={58} height={34} rx={4} fill="white" stroke={ink} strokeWidth={2} />
    <Monitor x={0} y={-11} angle={180} /><Chair x={0} y={24} angle={180} />
  </g>;
  if (!capacity) return null;
  const round = id === "meeting-4" || id === "meeting-5";
  const count = capacity / 2;
  const width = Math.min(r.w - 56, count * 49);
  return <g transform={`translate(${x} ${y})`} stroke={ink} strokeWidth={1.8} fill="#fbfdfb">
    {round ? <>
      <circle r={42} />
      {Array.from({ length: capacity }, (_, i) => <g key={i} transform={`rotate(${i * 360 / capacity})`}><Chair x={0} y={-55} /></g>)}
    </> : <>
      <rect x={-width / 2} y={-23} width={width} height={46} rx={5} />
      {Array.from({ length: count }, (_, i) => <g key={i} transform={`translate(${(i + 0.5 - count / 2) * width / count} 0)`}>
        <Chair x={0} y={-36} /><Chair x={0} y={36} angle={180} />
      </g>)}
      <rect x={-12} y={-5} width={24} height={10} rx={3} fill="#c1d4c4" stroke="#7c9a83" />
    </>}
  </g>;
}

export function DrawingArt({ model, floor }: { model: FloorDrawing; floor: FloorDto }) {
  const { blocks, drawing, settings } = model;
  const pattern = useId();
  const first = floor.id === "f1";
  const path = drawing.walls.map(({ a, b }) => `M${a.x} ${a.y}L${b.x} ${b.y}`).join(" ");
  const facade = drawing.walls.filter(line => {
    const { x, y } = line.a;
    if (horizontal(line)) return first ? y === 30 || y === 645 : y === 32 || y === 819 || y === 710 || (y === 614 && line.b.x <= 1230);
    return first ? x === 25 || x === 1265 : x === 23 || x === 2460 || ([856, 1230, 1490, 1580].includes(x) && y >= 614);
  });
  const border = facade.map(({ a, b }) => `M${a.x} ${a.y}L${b.x} ${b.y}`).join(" ");
  return <g aria-hidden="true" pointerEvents="none">
    <defs>
      <pattern id={pattern} width={12} height={12} patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
        <rect width={12} height={12} fill="#92a997" />
        <path d="M0 0v12m4 0V0" stroke="#f3f8f3" strokeWidth={2} />
      </pattern>
      <pattern id={pattern+"-paper"} width={31} height={27} patternUnits="userSpaceOnUse"><path d="M1 22l6 -3m11 -13l4 -2m-13 9l2 -1" stroke="#416950" opacity=".09" strokeWidth=".7"/></pattern>
    </defs>
    <path d={first ? "M25 30H1265V645H25Z" : "M23 32H2460V819H1580V614H1490V710H1230V614H856V819H23Z"} fill="#fafbfa" />
    {!first && <rect data-testid="spb-west-wing" x={23} y={32} width={833} height={787} fill="#f7f9f7" />}
    {!first && <rect x={settings.kitchen - 105} y={275} width={105} height={settings.aisle - 275} fill={`url(#${pattern})`} />}
    {blocks.map(block => {
      const { base, box, id } = block;
      return <g key={id} data-furniture={id} transform={`translate(${box.x} ${box.y}) scale(${box.w / base.w} ${box.h / base.h}) translate(${-base.x} ${-base.y})`}>
        <rect x={base.x} y={base.y} width={base.w} height={base.h} fill={id === "wc" && first ? "#fafbfa" : id === "wc" ? "#e1e4e2" : id.includes("kitchen") || id === "lounge" ? "#e6efe9" : "#f1f5f1"} />
        <rect {...{x:base.x,y:base.y,width:base.w,height:base.h}} fill={`url(#${pattern}-paper)`}/>
        <Furnish block={block} plan={model.source} />
      </g>;
    })}
    <path d={path} fill="none" stroke="#10291a" strokeWidth={8} strokeLinecap="square" />
    <path d={path} fill="none" stroke={`url(#${pattern})`} strokeWidth={3} strokeLinecap="square" />
    <path d={border} fill="none" stroke="#142f20" strokeWidth={12} strokeLinecap="square" />
    <path d={border} fill="none" stroke={`url(#${pattern})`} strokeWidth={7} strokeLinecap="square" />
    {!first && [23, 449, 856, 1220, 1560, 1920, 2460].map(x => <g key={x} transform={`translate(${x} 32)`}>
      <rect x={-13} y={-11} width={26} height={22} stroke={ink} strokeWidth={2} fill="#c6d3c7" />
      <path d="M-10 8L2 -8M-3 8L9 -8" stroke="#a9bcae" strokeWidth={3} />
    </g>)}
    {drawing.doors.map((door, i) => {
      const { a, b } = door;
      const half = lengthOf(door) / 2;
      if (horizontal(door) && half >= 36) return <path key={i} fill="none" stroke={ink} strokeWidth={2}
        d={`M${a.x} ${a.y}v${-half}a${half} ${half} 0 0 1 ${half} ${half}M${b.x} ${b.y}v${-half}a${half} ${half} 0 0 0 ${-half} ${half}`} />;
      return <Door key={i} door={door} right={settings.right} />;
    })}
  </g>;
}

export function SpbFloorArt({ floor, west }: { floor: FloorDto; west?: WestPlan | FloorDrawing }) {
  const model = west && "drawing" in west ? west : floorDrawing(floor.id, west ?? defaultWest);
  return <g data-testid="spb-source-plan" data-floor={floor.id}>
    <DrawingArt model={model} floor={floor} />
  </g>;
}
