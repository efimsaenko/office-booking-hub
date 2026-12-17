import {
  BriefcaseBusiness,
  CalendarSync,
  Handshake,
  LifeBuoy,
  Lightbulb,
  MessagesSquare,
  Monitor,
  PencilLine,
  Phone,
  Presentation,
  Projector,
  StickyNote,
  Users,
  Video,
  type LucideIcon,
} from "lucide-react";
import { equipmentLabel, meetingType, type MeetingTypeId } from "@/domain/catalog";
import { readableShade } from "@/lib/color";
import { cn } from "@/lib/utils";

export const MEETING_TYPE_ICONS: Record<MeetingTypeId, LucideIcon> = {
  planning: CalendarSync,
  sync: Users,
  "one-on-one": MessagesSquare,
  consultation: LifeBuoy,
  interview: BriefcaseBusiness,
  demo: Presentation,
  workshop: Lightbulb,
  external: Handshake,
};

export function MeetingTypeIcon({ typeId, className }: { typeId: MeetingTypeId; className?: string }) {
  const Icon = MEETING_TYPE_ICONS[typeId] ?? Users;
  return <Icon className={className} aria-hidden="true" />;
}

export function MeetingTypeBadge({ typeId, className }: { typeId: MeetingTypeId; className?: string }) {
  const type = meetingType(typeId);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold",
        className,
      )}
      style={{ backgroundColor: `${type.color}1f`, color: readableShade(type.color) }}
    >
      <MeetingTypeIcon typeId={typeId} className="size-3.5" />
      {type.label}
    </span>
  );
}

const EQUIPMENT_ICONS: Record<string, LucideIcon> = {
  tv: Monitor,
  vks: Video,
  camera: Video,
  whiteboard: PencilLine,
  projector: Projector,
  speakerphone: Phone,
  flipchart: StickyNote,
};

export function EquipmentList({ equipment, className }: { equipment: readonly string[]; className?: string }) {
  if (equipment.length === 0) return null;
  return (
    <span className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground", className)}>
      {equipment.map((id) => {
        const Icon = EQUIPMENT_ICONS[id] ?? Monitor;
        return (
          <span key={id} className="inline-flex items-center gap-1">
            <Icon className="size-3.5" aria-hidden="true" />
            {equipmentLabel(id)}
          </span>
        );
      })}
    </span>
  );
}

export function EquipmentIcons({ equipment }: { equipment: readonly string[] }) {
  return (
    <span className="flex items-center gap-1 text-muted-foreground">
      {equipment.map((id) => {
        const Icon = EQUIPMENT_ICONS[id] ?? Monitor;
        return <Icon key={id} className="size-3.5" aria-label={equipmentLabel(id)} />;
      })}
    </span>
  );
}
