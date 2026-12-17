import { cn } from "@/lib/utils";

const SHADES = ["#00490F", "#005813", "#007711", "#009A1F", "#18B037", "#3DD55C", "#62FA81"];


export function PixelField({ className, cols = 9, rows = 6 }: { className?: string; cols?: number; rows?: number }) {
  const cells = Array.from({ length: cols * rows }, (_, i) => {
    const x = i % cols;
    const y = Math.floor(i / cols);
    const t = (x + (rows - y)) / (cols + rows);
    const visible = ((x * 7 + y * 13) % 5) / 5 < t * 1.35 - 0.15;
    return { x, y, visible, color: SHADES[Math.min(SHADES.length - 1, Math.floor(t * SHADES.length))] };
  });
  return (
    <svg
      viewBox={`0 0 ${cols * 12} ${rows * 12}`}
      className={cn("pointer-events-none", className)}
      aria-hidden="true"
    >
      {cells
        .filter((c) => c.visible)
        .map((c) => (
          <rect key={`${c.x}-${c.y}`} x={c.x * 12 + 1} y={c.y * 12 + 1} width="10" height="10" rx="2" fill={c.color} />
        ))}
    </svg>
  );
}
