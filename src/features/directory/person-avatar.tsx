import { initials } from "@/domain/text";
import { cn } from "@/lib/utils";

const SIZES = {
  xs: "size-6 text-[10px]",
  sm: "size-8 text-xs",
  md: "size-10 text-sm",
  lg: "size-14 text-lg",
  xl: "size-20 text-2xl",
} as const;

type Props = {
  person: { fullName: string; avatarHue: number };
  size?: keyof typeof SIZES;
  className?: string;
};

/** Аватар-инициалы: у каждого свой оттенок, без загрузки фото. */
export function PersonAvatar({ person, size = "sm", className }: Props) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full font-bold",
        SIZES[size],
        className,
      )}
      style={{
        backgroundColor: `hsl(${person.avatarHue} var(--avatar-bg-s) var(--avatar-bg-l))`,
        color: `hsl(${person.avatarHue} var(--avatar-fg-s) var(--avatar-fg-l))`,
      }}
    >
      {initials(person.fullName)}
    </span>
  );
}

export function AvatarStack({
  people,
  max = 4,
  size = "xs",
}: {
  people: { id: string; fullName: string; avatarHue: number }[];
  max?: number;
  size?: keyof typeof SIZES;
}) {
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  return (
    <span className="flex -space-x-1.5">
      {shown.map((p) => (
        <PersonAvatar key={p.id} person={p} size={size} className="ring-2 ring-card" />
      ))}
      {rest > 0 && (
        <span
          className={cn(
            "inline-flex items-center justify-center rounded-full bg-muted font-semibold text-muted-foreground ring-2 ring-card",
            SIZES[size],
          )}
        >
          +{rest}
        </span>
      )}
    </span>
  );
}
