import { cn } from "@/lib/utils";


export function LogoMark({ className }: { className?: string }) {
  return <svg viewBox="0 0 32 32" className={cn("size-8 shrink-0",className)} aria-hidden="true"><rect width="32" height="32" rx="9" fill="#008A12"/><path d="M8 25V8h16v17M14 25v-7h4v7M12 13h8" stroke="white" fill="none" strokeWidth="2"/></svg>;
}
export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-[15px] font-extrabold tracking-tight">OFFICE</span>
          <span className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground">BOOKING HUB</span>
        </span>
      )}
    </span>
  );
}
