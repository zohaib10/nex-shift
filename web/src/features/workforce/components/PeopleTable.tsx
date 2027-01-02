"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import type { PersonRow } from "../hooks/useAnalytics";
import { toCsv } from "../utils/csv";
import { fmtNumber } from "../utils/format";
import { ChartCard } from "./ChartCard";
import { CsvButton } from "./CsvButton";
import { SortHeader } from "./SortHeader";

type SortKey = "name" | "shifts" | "hours" | "noShows" | "overtimeWeeks";
const COLUMNS: { key: SortKey; label: string; numeric: boolean }[] = [
  { key: "name", label: "Name", numeric: false },
  { key: "shifts", label: "Shifts", numeric: true },
  { key: "hours", label: "Scheduled hours", numeric: true },
  { key: "noShows", label: "Recorded no-shows", numeric: true },
  { key: "overtimeWeeks", label: "Over threshold", numeric: true },
];

/** Everyone in scope, sortable and searchable; the CSV has what's shown after searching. */
export function PeopleTable({
  people,
  thresholdHours,
  rangeLabel,
  fileTag,
}: {
  people: PersonRow[];
  thresholdHours: number;
  rangeLabel: string;
  fileTag: string;
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "hours", desc: true });
  const q = query.trim().toLowerCase();
  const rows = people
    .filter((p) => !q || [p.name, ...p.positions, ...p.locations].some((t) => t.toLowerCase().includes(q)))
    .sort((a, b) => {
      const d = sort.key === "name" ? a.name.localeCompare(b.name) : a[sort.key] - b[sort.key];
      return (sort.desc ? -d : d) || a.name.localeCompare(b.name);
    });
  const csv = () =>
    toCsv(
      ["Name", "Positions", "Locations", "Scheduled shifts", "Scheduled hours", "Recorded no-shows", `Weeks over ${thresholdHours} scheduled hours`, "Date range"],
      rows.map((p) => [p.name, p.positions.join("; "), p.locations.join("; "), p.shifts, p.hours, p.noShows, p.overtimeWeeks, rangeLabel]),
    );
  const toggle = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: key !== "name" }));

  return (
    <ChartCard
      title="Team members"
      subtitle={`“Over threshold” counts Monday–Sunday weeks with more than ${thresholdHours} scheduled hours here: a scheduling flag, not payroll overtime.`}
      actions={<CsvButton filename={`team-${fileTag}.csv`} build={csv} />}
    >
      <label className="relative block mb-[10px] max-w-[280px]">
        <span className="sr-only">Search team members</span>
        <Search className="absolute left-[10px] top-1/2 -translate-y-1/2 w-[14px] h-[14px] text-tx3" aria-hidden="true" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, position or location"
          className="w-full h-[34px] pl-[30px] pr-[10px] rounded-[8px] border border-brd2 bg-bg text-[0.8rem] text-tx outline-none focus:border-acc placeholder:text-tx3"
        />
      </label>
      <div className="overflow-x-auto -mx-[4px]">
        <table className="w-full min-w-[720px] text-[0.78rem]">
          <thead>
            <tr className="text-left text-tx3 border-b border-brd">
              {COLUMNS.slice(0, 1).map((c) => (
                <SortHeader key={c.key} col={c} sort={sort} onSort={toggle} />
              ))}
              <th scope="col" className="font-[500] py-[8px] px-[4px]">Positions</th>
              <th scope="col" className="font-[500] py-[8px] px-[4px]">Locations</th>
              {COLUMNS.slice(1).map((c) => (
                <SortHeader key={c.key} col={c} sort={sort} onSort={toggle} />
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className="border-b border-brd last:border-none">
                <th scope="row" className={`font-[500] py-[9px] px-[4px] text-left ${p.deleted ? "text-tx3" : "text-tx"}`}>{p.name}</th>
                <td className="py-[9px] px-[4px] text-tx2">{p.positions.join(", ") || "—"}</td>
                <td className="py-[9px] px-[4px] text-tx2">{p.locations.join(", ") || "—"}</td>
                <td className="py-[9px] px-[4px] text-right tabular-nums text-tx2">{p.shifts}</td>
                <td className="py-[9px] px-[4px] text-right tabular-nums text-tx2">{fmtNumber(p.hours)}</td>
                <td className="py-[9px] px-[4px] text-right tabular-nums text-tx2">{p.noShows}</td>
                <td className="py-[9px] px-[4px] text-right">
                  {p.overtimeWeeks ? (
                    <span className="inline-block rounded-full bg-amb/15 text-amb px-[8px] py-[1px] text-[0.7rem] font-[600]">
                      {p.overtimeWeeks} {p.overtimeWeeks === 1 ? "week" : "weeks"}
                    </span>
                  ) : (
                    <span className="text-tx3">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="text-[0.78rem] text-tx3 py-[16px] text-center">No one matches “{query}”.</p>}
      </div>
    </ChartCard>
  );
}

