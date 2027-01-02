"use client";

import { CheckCircle2, ClipboardList, Hourglass, Timer } from "lucide-react";
import { useAnalytics, type AnalyticsFilters, type RequestType } from "../hooks/useAnalytics";
import { fmtDay, fmtDuration, fmtNumber, fmtPct, REQUEST_STATUS_LABEL, REQUEST_TYPE_LABEL } from "../utils/format";
import { BarList } from "./BarList";
import { ChartCard } from "./ChartCard";
import { ColumnChart } from "./ColumnChart";
import { EmptyPeriod } from "./EmptyPeriod";
import { KpiCard } from "./KpiCard";
import { TabError } from "./TabError";
import { TabSkeleton } from "./TabSkeleton";

const TYPES: { key: RequestType; color: string }[] = [
  { key: "time_off", color: "var(--acc)" },
  { key: "time_change", color: "var(--blu)" },
  { key: "swap", color: "var(--vio)" },
];

export function RequestsTab({ orgId, filters }: { orgId: string; filters: AnalyticsFilters }) {
  const q = useAnalytics(orgId, "requests", filters);
  if (q.isPending) return <TabSkeleton />;
  if (!q.data) return <TabError onRetry={() => void q.refetch()} retrying={q.isFetching} />;
  const d = q.data;
  const k = d.kpis;

  return (
    <div className={`flex flex-col gap-[12px] transition-opacity ${q.isFetching ? "opacity-70" : ""}`}>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-[12px]">
        <KpiCard icon={ClipboardList} label="Requests" value={fmtNumber(k.total)} hint="Time off, time change and swap requests made in this period." />
        <KpiCard icon={Hourglass} label="Still open" value={fmtNumber(k.pending)} hint="Of those, requests still waiting on a coworker or a manager." />
        <KpiCard
          icon={CheckCircle2}
          label="Approval rate"
          value={k.approvalRate === null ? "Not available" : fmtPct(k.approvalRate)}
          note={k.approvalRate === null ? "No requests decided yet" : `${k.decided} decided`}
          hint="Approved out of approved plus denied. Open, withdrawn and coworker-declined requests never reached a manager, so they're left out."
        />
        <KpiCard
          icon={Timer}
          label="Avg decision time"
          value={k.avgDecisionHours === null ? "Not available" : fmtDuration(k.avgDecisionHours)}
          note={k.avgDecisionHours === null ? "No requests decided yet" : "From request to decision"}
          hint="Time from a request being made to a manager approving or denying it. For swaps this includes waiting for the coworker."
        />
      </div>

      {k.total === 0 ? (
        <EmptyPeriod what="shift requests" />
      ) : (
        <>
          <ChartCard title="Request volume" subtitle={d.granularity === "day" ? "Requests made per day" : "Requests made per week"}>
            <ColumnChart
              data={d.volume.map((v) => ({ ...v, label: fmtDay(v.from) }))}
              xKey="label"
              series={TYPES.map((t) => ({ key: t.key, label: REQUEST_TYPE_LABEL[t.key], color: t.color }))}
              summary={`${k.total} requests: ${TYPES.map((t) => `${d.byType[t.key]} ${REQUEST_TYPE_LABEL[t.key].toLowerCase()}`).join(", ")}.`}
            />
          </ChartCard>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-[12px]">
            <ChartCard title="By type">
              <BarList
                items={TYPES.map((t) => ({ key: t.key, label: REQUEST_TYPE_LABEL[t.key], value: d.byType[t.key], display: String(d.byType[t.key]) }))}
                emptyText="No requests."
              />
            </ChartCard>
            <ChartCard title="By status" subtitle="Where they stand now">
              <BarList
                items={Object.entries(d.byStatus)
                  .sort((a, b) => b[1] - a[1])
                  .map(([status, n]) => ({ key: status, label: REQUEST_STATUS_LABEL[status] ?? status, value: n, display: String(n) }))}
                emptyText="No requests."
              />
            </ChartCard>
            <ChartCard title="Avg decision time by type" subtitle="Approved or denied requests">
              <BarList
                items={d.decisionByType
                  .filter((t) => t.avgHours !== null)
                  .map((t) => ({ key: t.type, label: `${REQUEST_TYPE_LABEL[t.type]} (${t.count})`, value: t.avgHours!, display: fmtDuration(t.avgHours) }))}
                color="bg-blu"
                emptyText="No requests decided yet."
              />
            </ChartCard>
          </div>
        </>
      )}
      <p className="text-[0.7rem] text-tx3 leading-[1.6]">
        Requests are counted in the period they were made, by their status now. Decision times use the moment a manager approved or denied.
      </p>
    </div>
  );
}
