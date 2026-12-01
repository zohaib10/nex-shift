import { AlertTriangle, Calendar, Clock, Globe, MapPin, Pencil, Users } from "lucide-react";
import type { OrgLocation } from "@/context/OrgContext";
import { summarizeHours, timeZoneName } from "../utils/hours";

const actionClass =
  "h-[28px] px-[10px] rounded-[7px] border border-brd2 bg-transparent flex items-center gap-[5px] text-[0.74rem] font-[500] text-tx2 hover:bg-surf2 transition-colors cursor-pointer whitespace-nowrap";
const warnClass = "text-[#FFB000]";

/** One location on the Locations page: where it is, when it's open, who works there. */
export function LocationCard({
  location: l,
  people,
  onEdit,
  onEditHours,
  onOpenSchedule,
}: {
  location: OrgLocation;
  /** "3 staff · 1 manager"; undefined while the team loads. */
  people?: string;
  onEdit: () => void;
  onEditHours: () => void;
  onOpenSchedule: () => void;
}) {
  const address = [l.address, l.city, [l.state, l.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const hasHours = !!l.hours?.length;

  return (
    <div className="px-[17px] py-[14px] border-b border-brd last:border-none">
      <div className="flex flex-wrap items-start justify-between gap-[10px]">
        <div className="min-w-0">
          <div className="text-[0.9rem] font-[600] tracking-[-0.02em] text-tx truncate">{l.name}</div>
          <div className={`flex items-center gap-[6px] text-[0.74rem] mt-[3px] ${address ? "text-tx2" : warnClass}`}>
            {address ? <MapPin className="w-[12px] h-[12px] shrink-0" strokeWidth={2} /> : <AlertTriangle className="w-[12px] h-[12px] shrink-0" strokeWidth={2} />}
            <span className="truncate">{address || "No address yet"}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-[6px]">
          <button type="button" onClick={onEdit} className={actionClass}>
            <Pencil className="w-[12px] h-[12px]" strokeWidth={2} /> Edit details
          </button>
          <button type="button" onClick={onEditHours} className={actionClass}>
            <Clock className="w-[12px] h-[12px]" strokeWidth={2} /> {hasHours ? "Opening hours" : "Set hours"}
          </button>
          <button type="button" onClick={onOpenSchedule} className={actionClass}>
            <Calendar className="w-[12px] h-[12px]" strokeWidth={2} /> Schedule
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-[8px] mt-[12px] text-[0.74rem]">
        <div className={`flex items-center gap-[6px] min-w-0 ${l.timezone ? "text-tx2" : warnClass}`}>
          <Globe className="w-[12px] h-[12px] shrink-0 text-tx3" strokeWidth={2} />
          <span className="truncate" title={l.timezone ?? undefined}>{l.timezone ? timeZoneName(l.timezone) : "Time zone unknown: add the address"}</span>
        </div>
        <div className={`flex items-center gap-[6px] min-w-0 ${hasHours ? "text-tx2" : warnClass}`}>
          <Clock className="w-[12px] h-[12px] shrink-0 text-tx3" strokeWidth={2} />
          <span className="truncate" title={hasHours ? summarizeHours(l.hours!) : undefined}>
            {hasHours ? summarizeHours(l.hours!) : "No opening hours: coverage gaps can't be tracked"}
          </span>
        </div>
        <div className="flex items-center gap-[6px] min-w-0 text-tx2">
          <Users className="w-[12px] h-[12px] shrink-0 text-tx3" strokeWidth={2} />
          <span className="truncate">{people ?? "…"}</span>
        </div>
      </div>
    </div>
  );
}
