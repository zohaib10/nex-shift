"use client";

import { Ban, CalendarCheck, CalendarX2, FilePen, Layers } from "lucide-react";
import { useAnalytics, type AnalyticsFilters } from "../hooks/useAnalytics";
import { fmtHours, fmtNumber, fmtPct, fmtRange } from "../utils/format";
import { BarList } from "./BarList";
import { ChartCard } from "./ChartCard";
import { ConflictList } from "./ConflictList";
import { CoverageHeatmap } from "./CoverageHeatmap";
import { DataNote } from "./DataNote";
import { EmptyPeriod } from "./EmptyPeriod";
import { KpiCard } from "./KpiCard";
import { LocationTable } from "./LocationTable";
import { TabError } from "./TabError";
import { TabSkeleton } from "./TabSkeleton";

export function SchedulingTab({ orgId, filters }: { orgId: string; filters: AnalyticsFilters }) {
  const q = useAnalytics(orgId, "scheduling", filters);
  if (q.isPending) return <TabSkeleton />;
  if (!q.data) return <TabError onRetry={() => void q.refetch()} retrying={q.isFetching} />;
  const d = q.data;
  const c = d.counts;
  const rangeLabel = fmtRange(d.range.from, d.range.to);
  const rated = d.locationRows.filter((r) => r.coverage !== null);

  return (
    <div className={`flex flex-col gap-[12px] transition-opacity ${q.isFetching ? "opacity-70" : ""}`}>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-[12px]">
        <KpiCard icon={Layers} label="Total shifts" value={fmtNumber(c.total)} hint="Every shift starting in this period, whatever its status." />
        <KpiCard icon={CalendarCheck} label="Published" value={fmtNumber(c.published)} hint="Published shifts, assigned or not. Staff can see them." />
        <KpiCard icon={FilePen} label="Drafts" value={fmtNumber(c.draft)} hint="Shifts not published yet. Only managers and admins see them." />
        <KpiCard icon={CalendarX2} label="Published, unassigned" value={fmtNumber(c.open)} hint="Published shifts with nobody assigned." href={c.open > 0 ? "/dashboard/schedule" : undefined} />
        <KpiCard icon={Ban} label="Cancelled" value={fmtNumber(c.cancelled)} hint="Shifts called off after they were published." />
      </div>

      {c.total === 0 ? (
        <EmptyPeriod />
      ) : (
        <>
          <LocationTable rows={d.locationRows} rangeLabel={rangeLabel} fileTag={`${d.range.from}_${d.range.to}`} />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-[12px]">
            <ChartCard title="Hours by location" subtitle="Scheduled hours">
              <BarList
                items={d.locationRows.map((r) => ({ key: r.id, label: r.name, value: r.scheduledHours, display: fmtHours(r.scheduledHours) }))}
                emptyText="No locations."
              />
            </ChartCard>
            <ChartCard title="Coverage by location" subtitle="Share of opening hours covered">
              <BarList
                items={rated.map((r) => ({ key: r.id, label: r.name, value: r.coverage!, display: `${fmtPct(r.coverage)} · ${fmtNumber(r.uncoveredHours!)} h uncovered` }))}
                emptyText="No location here has opening hours set."
              />
            </ChartCard>
            <ChartCard title="Hours by position" subtitle="Scheduled hours">
              <BarList
                items={d.hoursByPosition.map((p) => ({ key: p.id ?? "none", label: p.name, value: p.hours, display: fmtHours(p.hours) }))}
                emptyText="No scheduled hours in this period."
              />
            </ChartCard>
          </div>
          <ChartCard title="Weekly staffing coverage" subtitle="Find recurring coverage gaps. Opening hours only, not required headcount.">
            <CoverageHeatmap cells={d.heatmap} />
          </ChartCard>
        </>
      )}
      <ConflictList conflicts={d.conflicts} />
      <DataNote />
    </div>
  );
}
