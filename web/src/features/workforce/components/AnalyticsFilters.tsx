"use client";

import { Select } from "@/components/ui/Select";
import { DatePicker } from "@/components/ui/DatePicker";
import type { Position } from "@/features/positions/hooks/usePositions";
import type { DayRange } from "../hooks/useAnalytics";
import { daysBetween, MAX_RANGE_DAYS, RANGE_PRESETS, type RangePreset } from "../utils/ranges";

/**
 * The date range (presets or two days) and the position. The location is
 * the sidebar's, like every other dashboard page.
 */
export function AnalyticsFilters({
  preset,
  onPreset,
  custom,
  onCustom,
  today,
  positions,
  positionId,
  onPosition,
}: {
  preset: RangePreset;
  onPreset: (p: RangePreset) => void;
  custom: DayRange;
  onCustom: (r: DayRange) => void;
  today: string;
  positions: Position[];
  positionId: string | null;
  onPosition: (id: string | null) => void;
}) {
  const tooLong = daysBetween(custom) > MAX_RANGE_DAYS;
  return (
    <div className="flex flex-col gap-[8px]">
      <div className="flex flex-wrap items-end gap-[8px]">
        <label className="w-full sm:w-[170px]">
          <span className="block text-[0.7rem] text-tx3 mb-[4px]">Date range</span>
          <Select value={preset} onChange={(e) => onPreset(e.target.value as RangePreset)}>
            {RANGE_PRESETS.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </Select>
        </label>
        {preset === "custom" && (
          <>
            <div className="flex-1 min-w-[140px] max-w-[180px]">
              <span className="block text-[0.7rem] text-tx3 mb-[4px]">From</span>
              <DatePicker value={custom.from} today={today} onChange={(from) => onCustom({ from, to: custom.to < from ? from : custom.to })} />
            </div>
            <div className="flex-1 min-w-[140px] max-w-[180px]">
              <span className="block text-[0.7rem] text-tx3 mb-[4px]">To</span>
              <DatePicker value={custom.to} today={today} onChange={(to) => onCustom({ from: custom.from > to ? to : custom.from, to })} />
            </div>
          </>
        )}
        {positions.length > 0 && (
          <label className="w-full sm:w-[190px]">
            <span className="block text-[0.7rem] text-tx3 mb-[4px]">Position</span>
            <Select value={positionId ?? ""} onChange={(e) => onPosition(e.target.value || null)}>
              <option value="">All positions</option>
              {positions.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
              <option value="none">No position</option>
            </Select>
          </label>
        )}
      </div>
      {preset === "custom" && tooLong && (
        <p className="text-[0.74rem] text-red" role="alert">Pick a range of up to a year.</p>
      )}
    </div>
  );
}
