"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { useOrg, type OrgLocation } from "@/context/OrgContext";
import { isOrgAdmin } from "@/lib/roles";
import { LocationRow } from "./LocationRow";
import { LocationPanel } from "@/features/locations/components/LocationPanel";
import { LocationHoursPanel } from "@/features/locations/components/LocationHoursPanel";

/** The location picker in the sidebar, plus adding and editing locations for admins. */
export function SidebarLocations() {
  const { activeOrg, activeLocId, setActiveLocId, addLocationToOrg, updateLocationInOrg, showAllLocations } = useOrg();
  const [panelOpen, setPanelOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<OrgLocation | null>(null);
  const [hoursForId, setHoursForId] = React.useState<string | null>(null);
  const isAdmin = isOrgAdmin(activeOrg?.role);
  const orgId = activeOrg?.id ?? null;
  const locations = activeOrg?.locations ?? [];

  return (
    <div className="px-[10px] py-[8px] shrink-0 border-b border-brd">
      <div className="text-[0.59rem] font-[600] tracking-[0.09em] uppercase px-[9px] pb-[4px] text-tx3">Locations</div>

      {/* Hidden when the user only has one location */}
      {showAllLocations && (
        <LocationRow
          label="All Locations"
          count={locations.length}
          active={activeLocId === null}
          onClick={() => setActiveLocId(null)}
        />
      )}
      {locations.map((loc) => {
        const active = activeLocId === loc.id;
        return (
          <LocationRow
            key={loc.id}
            label={loc.name}
            count={0}
            active={active}
            onClick={() => setActiveLocId(active && showAllLocations ? null : loc.id)}
            onEdit={isAdmin ? () => { setEditing(loc); setPanelOpen(true); } : undefined}
            needsAddress={isAdmin && !loc.timezone}
          />
        );
      })}

      {isAdmin && (
        <button
          onClick={() => { setEditing(null); setPanelOpen(true); }}
          className="flex items-center gap-[6px] px-[9px] py-[5px] rounded-[7px] w-full text-left mt-[3px] border-none bg-transparent cursor-pointer transition-all duration-150 group hover:bg-surf2"
        >
          <Plus className="w-[11px] h-[11px] shrink-0 text-tx3 group-hover:text-acc transition-colors duration-150" strokeWidth={2.5} />
          <span className="text-[0.74rem] transition-colors duration-150 text-tx3 group-hover:text-acc">Add location</span>
        </button>
      )}

      <LocationPanel
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        onSaved={(loc) => {
          if (!orgId) return;
          if (editing) updateLocationInOrg(orgId, loc);
          else addLocationToOrg(orgId, { ...loc, role: "manager" });
        }}
        orgId={orgId}
        location={editing}
        onEditHours={editing ? () => { setPanelOpen(false); setHoursForId(editing.id); } : undefined}
      />
      <LocationHoursPanel
        open={!!hoursForId}
        onClose={() => setHoursForId(null)}
        orgId={orgId}
        location={locations.find((l) => l.id === hoursForId)}
      />
    </div>
  );
}
