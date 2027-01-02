"use client";

import { CalendarX2, Clock, ShieldCheck, UserX } from "lucide-react";
import { useAnalytics, type AnalyticsFilters } from "../hooks/useAnalytics";
import { countChange, fmtHours, fmtNumber, fmtPct, fmtRange, pctChange, ptsChange } from "../utils/format";
import { BarList } from "./BarList";
import { ChartCard } from "./ChartCard";
import { CoverageHeatmap } from "./CoverageHeatmap";
import { DataNote } from "./DataNote";
import { EmptyPeriod } from "./EmptyPeriod";
import { HoursChart } from "./HoursChart";
import { KpiCard } from "./KpiCard";
import { NiaInsights } from "./NiaInsights";
import { ShiftDonut } from "./ShiftDonut";
import { TabError } from "./TabError";
import { TabSkeleton } from "./TabSkeleton";

export function OverviewTab({ orgId, filters }: { orgId: string; filters: AnalyticsFilters }) {
  const q = useAnalytics(orgId, "overview", filters);
  if (q.isPending) return <TabSkeleton />;
  if (!q.data) return <TabError onRetry={() => void q.refetch()} retrying={q.isFetching} />;
  const d = q.data;
  const k = d.kpis;
  const anyHours = d.locations.some((l) => l.hasHours);
  const empty = d.breakdown.total === 0 && k.scheduledHours.value === 0;
  const period = fmtRange(d.range.from, d.range.to);

  return (
    <div className={`flex flex-col gap-[12px] transition-opacity ${q.isFetching ? "opacity-70" : ""}`}>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-[12px]">
        <KpiCard
          icon={Clock}
          label="Scheduled hours"
          value={fmtNumber(k.scheduledHours.value)}
          comparison={pctChange(k.scheduledHours.changePct)}
          hint="Hours of published shifts with someone assigned, counting only the part inside the period. Drafts, open and cancelled shifts aren't included. Scheduled, not worked."
        />
        <KpiCard
          icon={ShieldCheck}
          label="Coverage rate"
          value={k.coverage.value !== null ? fmtPct(k.coverage.value) : anyHours ? "Not available" : "Not configured"}
          comparison={k.coverage.value !== null ? ptsChange(k.coverage.changePts, true) : undefined}
          note={
            k.coverage.value !== null
              ? `${fmtNumber(k.coverage.coveredHours)} of ${fmtNumber(k.coverage.operatingHours)} open hours`
              : anyHours
                ? "No opening hours fall in this period"
                : "Set opening hours on the Locations page"
          }
          hint="Share of opening hours with at least one person on a published shift. People on at the same time count once; recorded no-shows don't count. It shows whether opening hours are covered, not whether there are enough people."
        />
        <KpiCard
          icon={CalendarX2}
          label="Unassigned shifts"
          value={fmtNumber(k.unassigned.value)}
          comparison={countChange(k.unassigned.change, "open shifts")}
          hint="Published shifts starting in this period with nobody assigned."
          href={k.unassigned.value > 0 ? "/dashboard/schedule" : undefined}
        />
        <KpiCard
          icon={UserX}
          label="Recorded no-show rate"
          value={k.noShowRate.value !== null ? fmtPct(k.noShowRate.value) : "Not available"}
          comparison={k.noShowRate.value !== null ? ptsChange(k.noShowRate.changePts, false) : undefined}
          note={
            k.noShowRate.value !== null
              ? `${k.noShowRate.noShows} of ${k.noShowRate.eligible} started shifts`
              : "No scheduled shifts have started in this period"
          }
          hint="Shifts a manager marked as a no-show, out of published, assigned shifts that have started. NexShift has no clock-in, so unmarked shifts aren't confirmed attendance."
        />
      </div>

      {empty ? (
        <EmptyPeriod />
      ) : (
        <>
          <ChartCard title="Scheduled hours over time" subtitle={`${d.granularity === "day" ? "Per day" : "Per week"}, against the same point in the period before`}>
            <HoursChart data={d.hoursOverTime} />
          </ChartCard>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-[12px]">
            <ChartCard title="Shift breakdown" subtitle="Shifts starting in this period">
              <ShiftDonut data={d.breakdown} />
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

      {d.insights.length > 0 && (
        <NiaInsights
          insights={d.insights}
          question={`What stands out in our scheduling for ${period}? Look at coverage gaps, open shifts and anything I should act on.`}
        />
      )}
      <DataNote />
    </div>
  );
}
