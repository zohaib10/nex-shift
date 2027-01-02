"use client";

import { AlarmClock, Clock, UserCheck, Users } from "lucide-react";
import { useAnalytics, type AnalyticsFilters } from "../hooks/useAnalytics";
import { fmtHours, fmtNumber, fmtRange } from "../utils/format";
import { BarList } from "./BarList";
import { ChartCard } from "./ChartCard";
import { ColumnChart } from "./ColumnChart";
import { DataNote } from "./DataNote";
import { KpiCard } from "./KpiCard";
import { PeopleTable } from "./PeopleTable";
import { TabError } from "./TabError";
import { TabSkeleton } from "./TabSkeleton";

export function TeamTab({ orgId, filters }: { orgId: string; filters: AnalyticsFilters }) {
  const q = useAnalytics(orgId, "team", filters);
  if (q.isPending) return <TabSkeleton />;
  if (!q.data) return <TabError onRetry={() => void q.refetch()} retrying={q.isFetching} />;
  const d = q.data;
  const k = d.kpis;
  const scheduled = d.people.filter((p) => p.hours > 0);
  const noShows = d.people.filter((p) => p.noShows > 0).sort((a, b) => b.noShows - a.noShows);

  return (
    <div className={`flex flex-col gap-[12px] transition-opacity ${q.isFetching ? "opacity-70" : ""}`}>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-[12px]">
        <KpiCard icon={Users} label="Team members" value={fmtNumber(k.members)} hint="People who work at these locations now (deleted accounts excluded)." />
        <KpiCard icon={UserCheck} label="People scheduled" value={fmtNumber(k.scheduledPeople)} hint="People with published, assigned shift hours in this period." />
        <KpiCard
          icon={Clock}
          label="Avg hours per person"
          value={k.avgHours === null ? "Not available" : fmtNumber(k.avgHours)}
          note={k.avgHours === null ? "Nobody is scheduled in this period" : "Among people scheduled"}
          hint="Scheduled hours in this period divided by the number of people scheduled."
        />
        <KpiCard
          icon={AlarmClock}
          label="Potential overtime"
          value={fmtNumber(k.overtimePeople)}
          note={`Over ${d.thresholdHours} scheduled h in a week`}
          hint={`People scheduled over ${d.thresholdHours} hours in at least one Monday–Sunday week touching this period, at these locations. A scheduling flag, not a payroll or legal overtime calculation.`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-[12px]">
        <ChartCard title="Scheduled hours by person" subtitle="Most hours first">
          <BarList
            items={scheduled.map((p) => ({ key: p.id, label: p.name, value: p.hours, display: fmtHours(p.hours) }))}
            emptyText="Nobody is scheduled in this period."
          />
        </ChartCard>
        <ChartCard title="Workload distribution" subtitle="People by average scheduled hours per week">
          <ColumnChart
            data={d.distribution}
            xKey="label"
            series={[{ key: "count", label: "People", color: "var(--acc)" }]}
            summary={d.distribution.map((b) => `${b.label}: ${b.count}`).join(", ")}
          />
        </ChartCard>
        <ChartCard title="Hours by position" subtitle="Scheduled hours, by the shift's position">
          <BarList
            items={d.hoursByPosition.map((p) => ({ key: p.id ?? "none", label: p.name, value: p.hours, display: fmtHours(p.hours) }))}
            emptyText="No scheduled hours in this period."
          />
        </ChartCard>
        <ChartCard title="Recorded no-shows by person" subtitle="Only no-shows a manager recorded">
          <BarList
            items={noShows.map((p) => ({ key: p.id, label: p.name, value: p.noShows, display: String(p.noShows) }))}
            color="bg-red"
            emptyText="No recorded no-shows in this period."
          />
        </ChartCard>
      </div>

      <PeopleTable
        people={d.people}
        thresholdHours={d.thresholdHours}
        rangeLabel={fmtRange(d.range.from, d.range.to)}
        fileTag={`${d.range.from}_${d.range.to}`}
      />
      <DataNote>People&apos;s hours count only shifts at the locations shown.</DataNote>
    </div>
  );
}
