"use client";

import { useState } from "react";
import type { HeatCell } from "../hooks/useAnalytics";
import { fmtHour, fmtNumber, WEEKDAY_NAMES, weekdayShort } from "../utils/format";
import { cellState, HEAT_STYLE, hourSpan } from "../utils/heatmap";
import { HeatmapLegend } from "./HeatmapLegend";

const STATE_LABEL = { covered: "covered", partial: "partly covered", gap: "no one scheduled", closed: "closed" } as const;

/**
 * Opening-hour coverage by weekday and hour, in each location's local time,
 * over the whole range: a cell is covered only if every open minute in it
 * had someone on, on every such day. Hours shown run from the earliest to
 * the latest any location is open. Hover or focus a cell for its numbers.
 */
export function CoverageHeatmap({ cells }: { cells: HeatCell[] }) {
  const [focus, setFocus] = useState<HeatCell | null>(null);
  const span = hourSpan(cells);
  if (!span) {
    return <p className="text-[0.78rem] text-tx3 py-[24px] text-center">No opening hours are set for these locations, so coverage can’t be shown.</p>;
  }
  const hours = Array.from({ length: span[1] - span[0] + 1 }, (_, i) => span[0] + i);
  const at = new Map(cells.map((c) => [c.weekday * 24 + c.hour, c]));
  const describe = (c: HeatCell) => {
    const pct = Math.round((c.coveredMinutes / c.eligibleMinutes) * 1000) / 10;
    const uncovered = Math.max(0, c.eligibleMinutes - c.coveredMinutes);
    return `${WEEKDAY_NAMES[c.weekday]}, ${fmtHour(c.hour)}–${fmtHour(c.hour + 1)}: ${fmtNumber(pct)}% covered (${fmtNumber(Math.round(c.coveredMinutes))} of ${fmtNumber(Math.round(c.eligibleMinutes))} open minutes; ${fmtNumber(Math.round(uncovered))} uncovered)`;
  };
  const labelEvery = hours.length > 16 ? 3 : 2;
  return (
    <div>
      <div className="overflow-x-auto">
        <div
          role="grid"
          aria-label="Coverage by weekday and hour"
          className="grid gap-[3px] min-w-[520px]"
          style={{ gridTemplateColumns: `38px repeat(${hours.length}, minmax(0, 1fr))` }}
        >
          {WEEKDAY_NAMES.map((name, day) => (
            <div key={name} role="row" className="contents">
              <div role="rowheader" className="text-[0.72rem] text-tx2 flex items-center">{weekdayShort(day)}</div>
              {hours.map((h) => {
                const c = at.get(day * 24 + h);
                const state = cellState(c);
                return (
                  <div
                    key={h}
                    role="gridcell"
                    tabIndex={c ? 0 : -1}
                    aria-label={c ? describe(c) : `${name}, ${fmtHour(h)}: closed`}
                    title={c ? describe(c) : undefined}
                    onMouseEnter={() => c && setFocus(c)}
                    onFocus={() => c && setFocus(c)}
                    className={`h-[22px] md:h-[26px] rounded-[4px] ${HEAT_STYLE[state]} focus:outline-none focus-visible:ring-2 focus-visible:ring-tx`}
                  />
                );
              })}
            </div>
          ))}
          <div />
          {hours.map((h, i) => (
            <div key={h} className="text-[0.66rem] text-tx3 text-center pt-[4px] whitespace-nowrap" aria-hidden="true">
              {i % labelEvery === 0 ? fmtHour(h) : ""}
            </div>
          ))}
        </div>
      </div>
      <p className="mt-[8px] min-h-[18px] text-[0.74rem] text-tx2 text-center" aria-live="polite">
        {focus ? `${describe(focus)} · ${STATE_LABEL[cellState(focus)]}` : "Hover or tab to a cell for its numbers. Times are each location’s local time."}
      </p>
      <HeatmapLegend />
    </div>
  );
}
