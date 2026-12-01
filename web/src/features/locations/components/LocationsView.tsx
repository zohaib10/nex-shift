"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Building2, Plus } from "lucide-react";
import { useOrg, type UserOrg } from "@/context/OrgContext";
import { useTeam } from "@/features/team/hooks/useTeam";
import { LocationCard } from "./LocationCard";
import { LocationHoursPanel } from "./LocationHoursPanel";
import { LocationPanel } from "./LocationPanel";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Every location in the org: add one, fix its address, set its hours. Admins only. */
export function LocationsView({ org }: { org: UserOrg }) {
  const router = useRouter();
  const { addLocationToOrg, updateLocationInOrg, setActiveLocId } = useOrg();
  const { data: members } = useTeam(org.id);
  // null = closed; "new" = adding; otherwise the id being edited.
  const [detailsFor, setDetailsFor] = React.useState<string | null>(null);
  const [hoursFor, setHoursFor] = React.useState<string | null>(null);
  const editing = org.locations.find((l) => l.id === detailsFor) ?? null;

  // Admins work everywhere without being listed, so these are the people placed at each location.
  function peopleAt(locationId: string): string | undefined {
    if (!members) return undefined;
    const roles = members.flatMap((m) => m.locations.filter((l) => l.id === locationId).map((l) => l.role));
    const managers = roles.filter((r) => r === "manager").length;
    const staff = roles.length - managers;
    if (roles.length === 0) return "No one assigned yet";
    return [staff ? `${staff} staff` : "", managers ? plural(managers, "manager") : ""]
      .filter(Boolean)
      .join(" · ");
  }

  return (
    <>
      <div className="bg-surf border border-brd rounded-[14px] overflow-hidden animate-up">
        <div className="flex justify-between items-center gap-[12px] p-[13px_17px] border-b border-brd">
          <div className="min-w-0">
            <div className="text-[0.84rem] font-[600] tracking-[-0.02em] text-tx">Locations</div>
            <div className="text-[0.68rem] text-tx2 mt-[1px]">Each location&apos;s address sets its time zone; its opening hours are what coverage gaps are measured against.</div>
          </div>
          <button
            type="button"
            onClick={() => setDetailsFor("new")}
            className="h-[30px] px-[12px] rounded-[8px] bg-acc text-[#07090E] text-[0.76rem] font-[600] flex items-center gap-[5px] hover:opacity-85 transition-opacity border-none cursor-pointer shrink-0"
          >
            <Plus className="w-[13px] h-[13px]" strokeWidth={2.5} /> Add location
          </button>
        </div>

        {org.locations.length === 0 ? (
          <div className="flex flex-col items-center py-[40px] text-center">
            <Building2 className="w-[18px] h-[18px] text-tx3 mb-[8px]" strokeWidth={2} />
            <div className="text-[0.82rem] text-tx2">No locations yet.</div>
          </div>
        ) : (
          org.locations.map((l) => (
            <LocationCard
              key={l.id}
              location={l}
              people={peopleAt(l.id)}
              onEdit={() => setDetailsFor(l.id)}
              onEditHours={() => setHoursFor(l.id)}
              onOpenSchedule={() => { setActiveLocId(l.id); router.push("/dashboard/schedule"); }}
            />
          ))
        )}
      </div>

      <LocationPanel
        open={detailsFor !== null}
        onClose={() => setDetailsFor(null)}
        orgId={org.id}
        location={editing}
        onSaved={(loc) => (editing ? updateLocationInOrg(org.id, loc) : addLocationToOrg(org.id, { ...loc, role: "manager" }))}
        onEditHours={editing ? () => { setDetailsFor(null); setHoursFor(editing.id); } : undefined}
      />
      <LocationHoursPanel
        open={hoursFor !== null}
        onClose={() => setHoursFor(null)}
        orgId={org.id}
        location={org.locations.find((l) => l.id === hoursFor)}
      />
    </>
  );
}
