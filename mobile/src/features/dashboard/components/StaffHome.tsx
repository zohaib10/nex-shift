import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { useOrg } from "@/context/OrgContext";
import { Screen } from "@/components/ui/Screen";
import { MyUpcomingShifts } from "@/features/schedule/components/MyUpcomingShifts";
import { SwapRequestsPrompt } from "@/features/requests/components/SwapRequestsPrompt";
import { browserTimeZone, locationTimeZone } from "@/features/schedule/utils/time";
import { AvailabilityNudge } from "./AvailabilityNudge";
import { Greeting } from "./Greeting";
import { LocationList } from "./LocationList";
import { SectionTitle } from "@/components/ui/States";

/** Staff see their own shifts and where they work, nothing org-wide. Mirrors web's StaffDashboard. */
export function StaffHome() {
  const { activeOrg } = useOrg();
  const { profile } = useAuth();
  const qc = useQueryClient();
  const locations = activeOrg?.locations ?? [];
  const tz = locations.length === 1 ? locationTimeZone(locations[0]) : browserTimeZone();
  const date = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: tz });
  if (!activeOrg) return null;
  return (
    <Screen onRefresh={() => qc.invalidateQueries()}>
      <Greeting firstName={profile?.firstName} details={`${date} · ${activeOrg.name}`} />
      <AvailabilityNudge />
      <SwapRequestsPrompt orgId={activeOrg.id} />
      <SectionTitle title="My locations" hint="Where you work" />
      <LocationList locations={locations} />
      <MyUpcomingShifts orgId={activeOrg.id} locations={locations} />
    </Screen>
  );
}
