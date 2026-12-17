import {
  SPB_COORDINATION_BANK, SPB_OPEN_BANKS, SPB_OPEN_ROWS, SPB_OPERATIONS_BANKS,
  type WestPlan,
} from "@/domain/spb-floor";
import type { Segment } from "@/domain/route";

const ink = "#172e21";
const surface = "#f8fbf8";
type WingProps = { plan: WestPlan };

export function Door({ door: { a, b }, right }: { door: Segment; right: number }) {
  const horizontal = a.y === b.y;
  const size = horizontal ? b.x - a.x : b.y - a.y;
  const side = horizontal ? (a.y === 196 || a.y === 275 || a.y === 687 || a.y === 645 || a.y === 610 || (a.y === 286 && a.x >= 1440) ? -1 : 1) : (a.x === right ? -1 : 1);
  const hinge = horizontal ? a : b;
  const transform = horizontal ? `scale(1 ${side})` : `rotate(-90) scale(1 ${side})`;
  return <g transform={`translate(${hinge.x} ${hinge.y}) ${transform}`} fill="none" stroke={ink}>
    <path d={`M0 0V${size}`} strokeWidth={2.5} />
    <path d={`M0 ${size}A${size} ${size} 0 0 0 ${size} 0`} strokeWidth={1.6} />
  </g>;
}

export function Chair({ x, y, angle = 0 }: { x: number; y: number; angle?: number }) {
  return <g transform={`translate(${x} ${y}) rotate(${angle})`} fill={surface} stroke={ink} strokeWidth={1.6}>
    <rect x={-11} y={-9} width={22} height={18} rx={6} />
    <path d="M-11 -3Q-11 -12 0 -12T11 -3Q9 -8 0 -8T-11 -3Z" fill="#c2d4c6" />
  </g>;
}

export function Monitor({ x, y, angle = 0 }: { x: number; y: number; angle?: number }) {
  return <g transform={`translate(${x} ${y}) rotate(${angle})`} stroke="#64836b" strokeWidth={1}>
    <rect x={-11} y={-3} width={22} height={6} rx={1} fill="#adc4af" />
    <path d="M0 3v4m-6 0H6" strokeWidth={1.8} />
    <rect x={-9} y={-12} width={18} height={5} rx={1} fill="#d5e0d6" />
  </g>;
}

export function Cabinet({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x} ${y})`} stroke="#455f4b" strokeWidth={1.4}>
    <rect width={25} height={78} rx={1} fill="#f4f8f4" />
    <path d="M0 0L25 39H0L25 0M0 39L25 78M25 39L0 78" fill="none" stroke="#a5bba9" />
  </g>;
}

export function OpenOffice() {
  return <>
    <text x={449} y={77} fill="#0c1b10" fontSize={30} textAnchor="middle" fontWeight={800} letterSpacing={-1}>Опенспейс</text>
    <Cabinet x={50} y={96} />
    <g transform="translate(64 211)" stroke={ink} strokeWidth={1.4} fill={surface}>
      <rect x={-18} y={-21} width={36} height={42} rx={3} />
      <rect x={-23} y={-13} width={46} height={27} rx={3} fill="#dbe8dd" />
      <path d="M-23 0H23M-14 8H14V18H-14Z" />
      <circle cx={15} cy={-7} r={2} fill="#519067" />
    </g>
    {SPB_OPEN_BANKS.map((center) => <g key={center} transform={`translate(${center} 0)`}>
      <rect x={-39} y={96} width={78} height={138} rx={3} fill={surface} stroke={ink} strokeWidth={1.8} />
      <path d="M0 96V234M-39 142H39M-39 188H39" stroke="#6e8775" strokeWidth={1.3} />
      {SPB_OPEN_ROWS.map((y) => <g key={y}>
        <Chair x={-54} y={y} angle={-90} /><Chair x={54} y={y} angle={90} />
        <Monitor x={-15} y={y} angle={-90} /><Monitor x={15} y={y} angle={90} />
      </g>)}
    </g>)}
  </>;
}

export function Amphitheater({ plan }: WingProps) {
  return <g>
    {[65, 105, 145].map(x => [0, 1, 2].map(row => <Chair key={x + "/" + row} x={x - 6} y={294 + row * (plan.settings.aisle - 312) / 2} angle={-90} />))}
    <rect x={plan.settings.kitchen - 130} y={295} width={9} height={plan.settings.aisle - 315} rx={4} fill="#668579" />
  </g>;
}

export function WestKitchen({ plan }: WingProps) {
  const { kitchen, aisle } = plan.settings;
  return <g transform={`translate(${kitchen + 10} 281) scale(1.125 ${(aisle - 287) / 101}) translate(-557 -304)`} stroke={ink} fill={surface} strokeWidth={1.7}>
    <rect x={557} y={304} width={48} height={101} rx={2} />
    <path d="M557 338H605M557 371H605" />
    <g stroke="#6e8d77" fill="#e6efe7" strokeWidth={1.4}>
      <rect x={566} y={310} width={29} height={22} rx={4} />
      <path d="M580 306v11h6" fill="none" strokeWidth={2.5} />
      <circle cx={574} cy={354} r={7} /><circle cx={590} cy={354} r={5} />
      <rect x={567} y={378} width={28} height={19} rx={2} />
      <path d="M572 383h18m-18 4h18" />
    </g>
  </g>;
}

export function SouthOffices({ id }: { id: string }) {
  return <g fill={surface} stroke={ink} strokeWidth={1.7}>
    {id === "operations" && <Cabinet x={51} y={722} />}
    {(id === "operations" ? SPB_OPERATIONS_BANKS : id === "coordination" ? [SPB_COORDINATION_BANK] : []).map((x) => <g key={x} transform={`translate(${x} 770)`}>
      <rect x={-46} y={-21} width={92} height={42} rx={3} />
      <path d="M-46 0H46" stroke="#799280" />
      <Chair x={0} y={-32} /><Chair x={0} y={32} angle={180} />
      <Chair x={-60} y={0} angle={-90} />
      {x === SPB_COORDINATION_BANK && <Chair x={60} y={0} angle={90} />}
      <Monitor x={0} y={-6} /><Monitor x={0} y={6} angle={180} />
      <Monitor x={-27} y={0} angle={-90} />
      {x === SPB_COORDINATION_BANK && <Monitor x={27} y={0} angle={90} />}
    </g>)}
    {id === "wardrobe" && <path d="M725 670H842" />}
    {id === "wardrobe" && [740, 782, 824].map((x) => <path key={x} transform={`translate(${x} 641)`}
      d="M-3 4a4 4 0 1 1 5 3l-2 2v3L-16 22H16L0 12" stroke="#52775a" fill="none" />)}
  </g>;
}

