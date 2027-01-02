"use client";

import { useState } from "react";

/**
 * Horizontal bars scaled to the largest value: a label and value above a
 * track. Long lists show the first `limit` and a "Show all".
 */
export function BarList({
  items,
  limit = 8,
  color = "bg-acc",
  emptyText,
}: {
  items: { key: string; label: string; value: number; display: string }[];
  limit?: number;
  color?: string;
  emptyText: string;
}) {
  const [all, setAll] = useState(false);
  if (!items.length) return <p className="text-[0.78rem] text-tx3 py-[18px] text-center">{emptyText}</p>;
  const max = Math.max(...items.map((i) => i.value), 0);
  const shown = all ? items : items.slice(0, limit);
  return (
    <div>
      <ul className="flex flex-col gap-[11px]">
        {shown.map((i) => (
          <li key={i.key}>
            <div className="flex items-baseline justify-between gap-3 text-[0.76rem] mb-[5px]">
              <span className="text-tx2 truncate">{i.label}</span>
              <span className="text-tx font-[500] tabular-nums shrink-0">{i.display}</span>
            </div>
            <div className="h-[7px] rounded-full bg-surf2 overflow-hidden" aria-hidden="true">
              <div className={`h-full rounded-full ${color}`} style={{ width: `${max > 0 ? (i.value / max) * 100 : 0}%` }} />
            </div>
          </li>
        ))}
      </ul>
      {items.length > limit && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          className="mt-[12px] text-[0.74rem] font-medium text-acc hover:underline bg-transparent border-0 p-0 cursor-pointer"
        >
          {all ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
    </div>
  );
}
