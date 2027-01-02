"use client";

import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmtDay, fmtHours, fmtRange } from "../utils/format";
import { HoursTooltip, type HoursPoint } from "./HoursTooltip";

/**
 * Scheduled hours per day or week: this period (teal, filled) against the
 * same position in the period before (grey, dashed). Straight lines between
 * points, no smoothing.
 */
export function HoursChart({ data }: { data: HoursPoint[] }) {
  const total = data.reduce((a, p) => a + p.current, 0);
  const before = data.reduce((a, p) => a + p.previous, 0);
  return (
    <figure>
      <div className="h-[230px] md:h-[260px] -ml-[8px]" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data.map((p) => ({ ...p, label: fmtDay(p.from) }))} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="hours-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--acc)" stopOpacity={0.18} />
                <stop offset="100%" stopColor="var(--acc)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--brd)" strokeDasharray="4 4" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: "var(--tx3)", fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={24} />
            <YAxis tick={{ fill: "var(--tx3)", fontSize: 11 }} tickLine={false} axisLine={false} width={40} allowDecimals={false} />
            <Tooltip content={<HoursTooltip />} cursor={{ stroke: "var(--brd2)" }} />
            <Area type="linear" dataKey="current" stroke="var(--acc)" strokeWidth={2} fill="url(#hours-fill)" isAnimationActive={false} name="This period" />
            <Line type="linear" dataKey="previous" stroke="var(--tx3)" strokeWidth={1.5} strokeDasharray="5 4" dot={false} isAnimationActive={false} name="Previous period" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="mt-[8px] flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[0.72rem] text-tx2">
        <span className="inline-flex items-center gap-[6px]"><span className="w-[14px] h-[2px] bg-acc" /> This period</span>
        <span className="inline-flex items-center gap-[6px]"><span className="w-[14px] border-t-[2px] border-dashed border-tx3" /> Previous period</span>
        <span className="sr-only">
          {fmtHours(Math.round(total * 10) / 10)} scheduled, against {fmtHours(Math.round(before * 10) / 10)} in the period before.
          {data.map((p) => ` ${fmtRange(p.from, p.to)}: ${fmtHours(p.current)} (before: ${fmtHours(p.previous)}).`).join("")}
        </span>
      </figcaption>
    </figure>
  );
}
