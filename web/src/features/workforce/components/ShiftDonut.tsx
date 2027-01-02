"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { fmtNumber } from "../utils/format";

const SLICES = [
  { key: "assigned", label: "Published, assigned", color: "var(--acc)" },
  { key: "draft", label: "Draft", color: "var(--amb)" },
  { key: "open", label: "Published, unassigned", color: "var(--vio)" },
  { key: "cancelled", label: "Cancelled", color: "var(--red)" },
] as const;

type Breakdown = Record<(typeof SLICES)[number]["key"], number> & { total: number };

/** Shifts in the range, each in exactly one group; the groups add up to the total in the middle. */
export function ShiftDonut({ data }: { data: Breakdown }) {
  const slices = SLICES.map((s) => ({ ...s, value: data[s.key] }));
  const pct = (n: number) => (data.total ? `${fmtNumber(Math.round((n / data.total) * 1000) / 10)}%` : "0%");
  return (
    <div>
      <div className="relative h-[180px]" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data.total ? slices.filter((s) => s.value > 0) : [{ key: "none", label: "None", value: 1, color: "var(--surf2)" }]}
              dataKey="value"
              nameKey="label"
              innerRadius="68%"
              outerRadius="96%"
              paddingAngle={data.total ? 1.5 : 0}
              stroke="none"
              isAnimationActive={false}
            >
              {(data.total ? slices.filter((s) => s.value > 0) : [{ color: "var(--surf2)", key: "none" }]).map((s) => (
                <Cell key={s.key} fill={s.color} />
              ))}
            </Pie>
            {data.total > 0 && (
              <Tooltip
                formatter={(v, name) => [`${v} (${pct(Number(v))})`, name]}
                contentStyle={{ background: "var(--surf2)", border: "1px solid var(--brd2)", borderRadius: 8, fontSize: 12 }}
                itemStyle={{ color: "var(--tx)" }}
              />
            )}
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-[1.7rem] font-[700] text-tx leading-none tracking-[-0.03em]">{fmtNumber(data.total)}</span>
          <span className="text-[0.72rem] text-tx3 mt-[4px]">Total shifts</span>
        </div>
      </div>
      <ul className="mt-[14px] flex flex-col gap-[7px]" aria-label={`${data.total} shifts`}>
        {slices.map((s) => (
          <li key={s.key} className="flex items-center gap-[8px] text-[0.76rem]">
            <span className="w-[9px] h-[9px] rounded-full shrink-0" style={{ background: s.color }} aria-hidden="true" />
            <span className="text-tx2 flex-1">{s.label}</span>
            <span className="text-tx font-[500] tabular-nums">{s.value}</span>
            <span className="text-tx3 w-[44px] text-right tabular-nums">{pct(s.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
