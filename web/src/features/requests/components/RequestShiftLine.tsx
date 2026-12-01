import { PositionChip } from "@/features/positions/components/PositionChip";
import { dateKeyIn, dayLabel, timeRange } from "@/features/schedule/utils/time";

/** A shift inside a request: day, time, position, and optionally whose it is. */
export function RequestShiftLine({
  shift,
  tz,
  label,
  who,
  struck = false,
}: {
  shift: { startsAt: string; endsAt: string; position: { name: string; color: string } | null };
  tz: string;
  /** E.g. "Gives up", "Takes". */
  label?: string;
  who?: string;
  /** Crossed out, e.g. the old times in a time change. */
  struck?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-[8px] gap-y-[4px] text-[0.78rem]">
      {label && <span className="text-[0.62rem] font-[600] uppercase tracking-[0.07em] text-tx3 w-[64px] shrink-0">{label}</span>}
      <span className={`font-[600] text-tx tabular-nums ${struck ? "line-through text-tx3" : ""}`}>
        {dayLabel(dateKeyIn(shift.startsAt, tz))} · {timeRange(shift.startsAt, shift.endsAt, tz)}
      </span>
      {shift.position && <PositionChip position={shift.position} />}
      {who && <span className="text-tx2">{who}</span>}
    </div>
  );
}
