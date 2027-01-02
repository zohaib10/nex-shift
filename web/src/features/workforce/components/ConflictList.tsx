import type { SchedulingData } from "../hooks/useAnalytics";
import { fmtRange } from "../utils/format";
import { ChartCard } from "./ChartCard";

/** Upcoming shifts outside the assignee's availability, the same check the schedule shows. */
export function ConflictList({ conflicts }: { conflicts: SchedulingData["conflicts"] }) {
  return (
    <ChartCard
      title="Upcoming availability conflicts"
      subtitle={`Assigned shifts outside someone’s availability, ${fmtRange(conflicts.from, conflicts.to)} (the next 14 days, whatever the range)`}
    >
      {conflicts.items.length === 0 ? (
        <p className="text-[0.78rem] text-tx3 py-[14px] text-center">No conflicts in the next 14 days.</p>
      ) : (
        <>
          <ul className="flex flex-col divide-y divide-brd">
            {conflicts.items.map((c) => (
              <li key={c.shiftId} className="py-[8px] flex flex-wrap items-baseline justify-between gap-x-3 text-[0.78rem]">
                <span className="text-tx font-[500]">{c.person}</span>
                <span className="text-tx2">{c.day}, {c.time} · {c.location}</span>
              </li>
            ))}
          </ul>
          {conflicts.total > conflicts.items.length && (
            <p className="mt-[8px] text-[0.72rem] text-tx3">And {conflicts.total - conflicts.items.length} more.</p>
          )}
        </>
      )}
    </ChartCard>
  );
}
