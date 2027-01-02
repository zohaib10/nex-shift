"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/** Vertical bars, stacked when there's more than one series. */
type Row = Record<string, string | number>;

export function ColumnChart({
  data,
  xKey,
  series,
  summary,
}: {
  data: Row[];
  xKey: string;
  series: { key: string; label: string; color: string }[];
  /** What the chart shows, for screen readers. */
  summary: string;
}) {
  return (
    <figure>
      <div className="h-[220px] -ml-[8px]" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="var(--brd)" strokeDasharray="4 4" vertical={false} />
            <XAxis dataKey={xKey} tick={{ fill: "var(--tx3)", fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={16} />
            <YAxis tick={{ fill: "var(--tx3)", fontSize: 11 }} tickLine={false} axisLine={false} width={32} allowDecimals={false} />
            <Tooltip
              cursor={{ fill: "var(--surf2)" }}
              contentStyle={{ background: "var(--surf2)", border: "1px solid var(--brd2)", borderRadius: 8, fontSize: 12 }}
              labelStyle={{ color: "var(--tx)", fontWeight: 600 }}
            />
            {series.map((s, i) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.label}
                stackId="a"
                fill={s.color}
                radius={i === series.length - 1 ? [3, 3, 0, 0] : 0}
                isAnimationActive={false}
                maxBarSize={36}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      {series.length > 1 && (
        <div className="mt-[8px] flex flex-wrap justify-center gap-x-4 gap-y-1 text-[0.72rem] text-tx2" aria-hidden="true">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-[6px]">
              <span className="w-[9px] h-[9px] rounded-[2px]" style={{ background: s.color }} /> {s.label}
            </span>
          ))}
        </div>
      )}
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  );
}
