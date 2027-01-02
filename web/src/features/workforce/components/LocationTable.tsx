import type { LocationRow } from "../hooks/useAnalytics";
import { toCsv } from "../utils/csv";
import { fmtNumber, fmtPct } from "../utils/format";
import { ChartCard } from "./ChartCard";
import { CsvButton } from "./CsvButton";

/** Locations side by side; the CSV has the same columns with units. */
export function LocationTable({ rows, rangeLabel, fileTag }: { rows: LocationRow[]; rangeLabel: string; fileTag: string }) {
  const csv = () =>
    toCsv(
      ["Location", "Scheduled hours", "Shifts", "Unassigned shifts", "Coverage rate (%)", "Uncovered operating hours", "Date range"],
      rows.map((r) => [r.name, r.scheduledHours, r.shifts, r.unassigned, r.coverage, r.uncoveredHours, rangeLabel]),
    );
  return (
    <ChartCard title="Locations" subtitle="Compared over the selected period" actions={<CsvButton filename={`locations-${fileTag}.csv`} build={csv} />}>
      <div className="overflow-x-auto -mx-[4px]">
        <table className="w-full min-w-[560px] text-[0.78rem]">
          <thead>
            <tr className="text-left text-tx3 border-b border-brd">
              <th scope="col" className="font-[500] py-[8px] px-[4px]">Location</th>
              <th scope="col" className="font-[500] py-[8px] px-[4px] text-right">Scheduled hours</th>
              <th scope="col" className="font-[500] py-[8px] px-[4px] text-right">Shifts</th>
              <th scope="col" className="font-[500] py-[8px] px-[4px] text-right">Unassigned</th>
              <th scope="col" className="font-[500] py-[8px] px-[4px] text-right">Coverage</th>
              <th scope="col" className="font-[500] py-[8px] px-[4px] text-right">Uncovered hours</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-brd last:border-none">
                <th scope="row" className="font-[500] text-tx py-[9px] px-[4px] text-left">{r.name}</th>
                <td className="py-[9px] px-[4px] text-right tabular-nums text-tx2">{fmtNumber(r.scheduledHours)}</td>
                <td className="py-[9px] px-[4px] text-right tabular-nums text-tx2">{r.shifts}</td>
                <td className="py-[9px] px-[4px] text-right tabular-nums text-tx2">{r.unassigned}</td>
                <td className="py-[9px] px-[4px] text-right tabular-nums text-tx2">{r.coverage === null ? <span className="text-tx3">No hours set</span> : fmtPct(r.coverage)}</td>
                <td className="py-[9px] px-[4px] text-right tabular-nums text-tx2">{r.uncoveredHours === null ? "—" : fmtNumber(r.uncoveredHours)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ChartCard>
  );
}
