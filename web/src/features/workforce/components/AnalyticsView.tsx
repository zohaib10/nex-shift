"use client";

import { useState } from "react";
import { useOrg } from "@/context/OrgContext";
import { managedLocations } from "@/lib/roles";
import { Tabs } from "@/components/ui/Tabs";
import { NoAccess } from "@/features/dashboard/components/NoAccess";
import { usePositions } from "@/features/positions/hooks/usePositions";
import { useNow } from "@/features/schedule/hooks/useNow";
import { browserTimeZone, dateKeyIn, locationTimeZone } from "@/features/schedule/utils/time";
import type { AnalyticsFilters as Filters, AnalyticsTab } from "../hooks/useAnalytics";
import { fmtRange } from "../utils/format";
import { daysBetween, MAX_RANGE_DAYS, presetRange, type RangePreset } from "../utils/ranges";
import { AnalyticsFilters } from "./AnalyticsFilters";
import { OverviewTab } from "./OverviewTab";
import { RequestsTab } from "./RequestsTab";
import { SchedulingTab } from "./SchedulingTab";
import { TeamTab } from "./TeamTab";

const TABS: { value: AnalyticsTab; label: string }[] = [
  { value: "overview", label: "Overview" },
  { value: "scheduling", label: "Scheduling" },
  { value: "team", label: "Team" },
  { value: "requests", label: "Requests" },
];

/**
 * The Analytics page: filters, tabs, and the selected tab. Scope is the
 * sidebar's location (or every location the person manages); the backend
 * checks it again and never widens it.
 */
export function AnalyticsView() {
  const { activeOrg, activeLocId } = useOrg();
  const managed = managedLocations(activeOrg);
  const location = activeOrg?.locations.find((l) => l.id === activeLocId);
  const tz = location ? locationTimeZone(location) : browserTimeZone();
  const today = dateKeyIn(useNow(), tz);

  const [tab, setTab] = useState<AnalyticsTab>("overview");
  const [preset, setPreset] = useState<RangePreset>("30d");
  const [custom, setCustom] = useState(() => presetRange("30d", today));
  const [positionId, setPositionId] = useState<string | null>(null);
  const positions = usePositions(activeOrg?.id ?? null).data ?? [];

  if (!activeOrg) return null;
  if (!managed.length) {
    return <NoAccess title="Only admins and managers can see analytics" hint="Ask an admin if you need these figures." />;
  }
  if (activeLocId && !managed.some((l) => l.id === activeLocId)) {
    return <NoAccess title="You don’t manage this location" hint="Pick a location you manage, or All Locations, in the sidebar." />;
  }

  const customOk = daysBetween(custom) <= MAX_RANGE_DAYS;
  const range = preset === "custom" ? custom : presetRange(preset, today);
  const filters: Filters = { range, locationId: activeLocId, positionId };
  const choosePreset = (p: RangePreset) => {
    // Custom starts from whatever was showing.
    if (p === "custom") setCustom(range);
    setPreset(p);
  };

  return (
    <div className="flex flex-col gap-[12px]">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-[10px]">
        <AnalyticsFilters
          preset={preset}
          onPreset={choosePreset}
          custom={custom}
          onCustom={setCustom}
          today={today}
          positions={positions}
          positionId={positionId}
          onPosition={setPositionId}
        />
        <p className="text-[0.74rem] text-tx3">
          {fmtRange(range.from, range.to)} · {location?.name ?? (managed.length === activeOrg.locations.length ? "All locations" : "Your locations")}
        </p>
      </div>
      <Tabs tabs={TABS} value={tab} onChange={setTab} />
      {(customOk || preset !== "custom") && (
        <>
          {tab === "overview" && <OverviewTab orgId={activeOrg.id} filters={filters} />}
          {tab === "scheduling" && <SchedulingTab orgId={activeOrg.id} filters={filters} />}
          {tab === "team" && <TeamTab orgId={activeOrg.id} filters={filters} />}
          {tab === "requests" && <RequestsTab orgId={activeOrg.id} filters={filters} />}
        </>
      )}
    </div>
  );
}
