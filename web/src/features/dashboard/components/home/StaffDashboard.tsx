"use client";

import { useOrg } from "@/context/OrgContext";
import { browserTimeZone, locationTimeZone } from "@/features/schedule/utils/time";
import { MyShiftTiles } from "@/features/schedule/components/MyShiftTiles";
import { SetAvailabilityPrompt } from "@/features/availability/components/SetAvailabilityPrompt";
import { SwapRequestsPrompt } from "@/features/requests/components/SwapRequestsPrompt";
import type { SessionUser } from "../../types";
import { Topbar } from "../Topbar";
import { Greeting } from "./Greeting";
import { MyLocationsCard } from "./MyLocationsCard";

/** Staff see their own shifts and the locations they work at, nothing org-wide. */
export function StaffDashboard({ user }: { user: SessionUser | null }) {
  const { activeOrg } = useOrg();
  // Someone who works at one location sees its day; across several there's no single one, so use theirs.
  const locations = activeOrg?.locations ?? [];
  const tz = locations.length === 1 ? locationTimeZone(locations[0]) : browserTimeZone();
  const dateStr = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: tz });

  return (
    <>
      <Topbar title="My Shifts" />
      <div className="flex-1 overflow-y-auto p-[14px] md:p-[22px]">
        <Greeting firstName={user?.firstName} details={`${dateStr} · ${activeOrg?.name ?? ""}`} />
        {/* Not dismissable: staff have no Settings page to bring it back, and it goes once they save. */}
        <SetAvailabilityPrompt />
        <SwapRequestsPrompt orgId={activeOrg?.id ?? null} />
        <div className="grid grid-cols-1 md:grid-cols-[1fr_280px] gap-[14px] items-start" style={{ animation: "up 0.5s 0.06s both" }}>
          <MyShiftTiles orgId={activeOrg?.id ?? null} locations={activeOrg?.locations ?? []} />
          {/* A sidebar column on desktop; on a phone it sits above the shifts instead of after the whole list. */}
          <MyLocationsCard locations={activeOrg?.locations ?? []} className="order-first md:order-none" />
        </div>
      </div>
    </>
  );
}
