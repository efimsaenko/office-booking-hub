import { requestTime } from "@/server/request-time";
import { Evidence } from "@/features/admin/evidence";
import type { Metadata } from "next";
import { Download, Lightbulb } from "lucide-react";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { meetingType } from "@/domain/catalog";
import { WEEKDAY_SHORT } from "@/domain/recurrence";
import { atLocal, formatDayShort, formatDuration } from "@/domain/time";
import { Heatmap, RoomUsageList } from "@/features/admin/utilization-chart";
import { MeetingCulture } from "@/features/admin/meeting-culture";
import { ActivityList } from "@/features/map/activity-list";
import { RoomsManager } from "@/features/admin/rooms-manager";
import { PageHeader, Panel } from "@/features/shell/panel";
import { getAnalyticsReport } from "@/server/queries/analytics";
import { getFeedbackSummary } from "@/server/queries/feedback";
import { getOfficeData, getOfficeScope, roomsInOffice } from "@/server/queries/office";
import { isAdmin, requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Аналитика офиса" };

const pct = (ratio: number) => `${Math.round(ratio * 100)}%`;
const WEEKDAY_LONG = ["понедельник", "вторник", "среду", "четверг", "пятницу"];

export default async function AdminPage() {
  const user = await requireUser();
  const now = requestTime();
  if (user.appRole === "employee") redirect("/");
  const scope = await getOfficeScope(user.floorId);
  const [{ analytics: a, startKey, endKey }, office, feedback] = await Promise.all([
    getAnalyticsReport(scope.activeOfficeId, 14),
    getOfficeData(),
    getFeedbackSummary(),
  ]);
  const officeRooms = roomsInOffice(office, scope.activeOfficeId);
  const city = office.offices.find((o) => o.id === scope.activeOfficeId)?.city ?? "";
  const busiest = a.rooms[0];
  const quietest = [...a.rooms].reverse().find((r) => r.meetings > 0);
  const smallRooms = officeRooms.filter((r) => r.capacity <= 4).map((r) => `«${r.name}»`);

  const insights = [
    a.peak && `Пик загрузки — ${WEEKDAY_LONG[a.peak.weekday - 1]} в ${a.peak.hour}:00: занято ${pct(a.peak.ratio)} переговорок. В это время предлагайте фокус-комнаты и онлайн-формат.`,
    a.noShow.count > 0 &&
      `${a.noShow.count} броней (${pct(a.noShow.rate)}) освобождены без подтверждения. Автоосвобождение вернуло коллегам ${formatDuration(Math.round(a.noShow.freedMin))} переговорочного времени.`,
    ...a.oversized.slice(0, 2).map(
      (r) =>
        `«${r.name}» на ${r.capacity} мест в среднем бронируют на ${r.avgAttendees.toFixed(1).replace(".", ",")} чел. Малым группам подойдут ${smallRooms.slice(0, 3).join(", ")} — большая комната освободится для общих встреч.`,
    ),
    busiest && quietest && busiest.roomId !== quietest.roomId &&
      `Самая востребованная — «${busiest.name}» (${pct(busiest.utilization)}), самая свободная — «${quietest.name}» (${pct(quietest.utilization)}). Стоит проверить, удобно ли до неё добираться и хватает ли оборудования.`,
  ].filter((text): text is string => Boolean(text));

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader
        title={`Аналитика офиса · ${city}`}
        description={`Данные за ${formatDayShort(atLocal(startKey, 12 * 60))} — ${formatDayShort(atLocal(endKey, 12 * 60))}, рабочие дни 08:00–21:00. Другой город — переключатель справа сверху.`}
        actions={
          <Button variant="outline" asChild>
            <a href={`/api/admin/export?from=${startKey}&to=${endKey}&office=${scope.activeOfficeId}`} download><Download /> Выгрузить CSV</a>
          </Button>
        }
      />

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Загрузка переговорок" value={pct(a.totals.utilization)} hint={`${formatDuration(Math.round(a.totals.bookedMin))} встреч за 2 недели`} />
        <Kpi label="Подтверждённые брони" value={String(a.totals.meetings)} hint={`отменено ${a.cancelled}`} />
        <Kpi label="Автоосвобождение" value={pct(a.noShow.rate)} hint={`${a.noShow.count} броней освобождены автоматически`} tone="warn" />
        <Kpi label="Плановая заполненность" value={pct(a.totals.seatRatio)} hint="по спискам участников, без проверки явки" />
      </section>

      <Evidence roomIds={officeRooms.filter(r=>r.isActive).map(r=>r.id)} officeId={scope.activeOfficeId} from={startKey} to={endKey} />

      {insights.length > 0 && (
        <section className="rounded-[1.75rem] border border-brand/30 bg-brand-soft/40 p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold"><Lightbulb className="size-5 text-brand" /> Что стоит сделать</h2>
          <ul className="mt-3 space-y-2">
            {insights.map((text) => (
              <li key={text} className="flex gap-2 text-foreground/85"><span className="text-brand-text" aria-hidden="true">•</span>{text}</li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Panel title="Когда офис загружен" description="Доля занятых переговорок, % — по дням недели и часам">
          <Heatmap heatmap={a.heatmap} hours={a.hours} />
          {a.peak && (
            <p className="mt-3 text-sm text-muted-foreground">
              Пик: {WEEKDAY_SHORT[a.peak.weekday - 1]} {a.peak.hour}:00 — {pct(a.peak.ratio)}
            </p>
          )}
        </Panel>
        <Panel title="Типы встреч" description="Из чего состоит рабочая неделя">
          <ul className="space-y-2">
            {a.types.map((t) => {
              const type = meetingType(t.typeId);
              const share = t.count / Math.max(1, a.totals.meetings);
              return (
                <li key={t.typeId} className="grid grid-cols-[8rem_minmax(0,1fr)_3rem] items-center gap-3 text-sm">
                  <span className="truncate font-medium">{type.label}</span>
                  <span className="h-2.5 overflow-hidden rounded-full bg-surface">
                    <span className="block h-full rounded-full" style={{ width: pct(share), backgroundColor: type.color }} />
                  </span>
                  <span className="text-right font-semibold tabular">{t.count}</span>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>

      <Panel title="Загрузка по переговоркам" description="Полоса — доля рабочего времени, когда комната занята">
        <RoomUsageList rooms={a.rooms} />
      </Panel>

      <Panel title="Культура встреч" description="Опрос после встречи за 30 дней: полезна ли и хватило ли времени. Советы по длительности видны и в диалоге брони">
        <MeetingCulture summary={feedback} />
      </Panel>

      {isAdmin(user) && <a className="inline-block rounded-xl bg-primary px-4 py-3 text-primary-foreground" href="/activities#manage">Управление активностями и посещениями</a>}
      {isAdmin(user) && <ActivityList office={scope.activeOfficeId} now={now} />}
      {isAdmin(user) && (
        <Panel title="Управление переговорками" description="Закрыть комнату на ремонт или поправить вместимость — изменения видны всем сразу">
          <RoomsManager rooms={officeRooms} />
        </Panel>
      )}
    </div>
  );
}

function Kpi({ label, value, hint, tone }: { label: string; value: string; hint: string; tone?: "warn" }) {
  return (
    <div className="rounded-[1.75rem] border bg-card p-5">
      <p className="text-sm font-semibold text-muted-foreground">{label}</p>
      <p className={`mt-2 text-4xl font-bold tabular ${tone === "warn" ? "text-amber-700" : "text-foreground"}`}>{value}</p>
      <p className="mt-1 text-sm text-muted-foreground">{hint}</p>
    </div>
  );
}
