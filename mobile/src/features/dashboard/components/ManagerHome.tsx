import { View } from "react-native";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { useOrg } from "@/context/OrgContext";
import { managedLocations } from "@/lib/roles";
import { Card } from "@/components/ui/Card";
import { Screen } from "@/components/ui/Screen";
import { Loading, SectionTitle } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { useShiftRequests } from "@/features/requests/hooks/useShiftRequests";
import { SwapRequestsPrompt } from "@/features/requests/components/SwapRequestsPrompt";
import { ShiftListRow } from "@/features/schedule/components/ShiftListRow";
import { useNow } from "@/features/schedule/hooks/useNow";
import { useShifts } from "@/features/schedule/hooks/useShifts";
import { paddedWeekRange, shiftStats } from "@/features/schedule/utils/stats";
import { browserTimeZone, locationTimeZone } from "@/features/schedule/utils/time";
import { AvailabilityNudge } from "./AvailabilityNudge";
import { Greeting } from "./Greeting";
import { StatTile } from "./StatTile";

/** Admins and managers on the go: today's numbers, who's on now, today's schedule. Mirrors web's ManagerDashboard. */
export function ManagerHome() {
  const { activeOrg, activeLocId } = useOrg();
  const { profile } = useAuth();
  const qc = useQueryClient();
  const now = useNow();
  const orgId = activeOrg?.id ?? null;
  const locations = activeOrg?.locations ?? [];
  const managed = managedLocations(activeOrg);
  const tzOf = (id: string) => locationTimeZone(locations.find((l) => l.id === id));
  const { data: shifts = [], isLoading } = useShifts(orgId, paddedWeekRange(now), activeLocId, 60_000);
  const { data: requests = [] } = useShiftRequests(orgId, activeLocId);
  const stats = shiftStats(shifts, tzOf, now);
  const pending = requests.filter((r) => r.status === "pending" && managed.some((l) => l.id === r.locationId)).length;

  const locName = activeLocId ? (locations.find((l) => l.id === activeLocId)?.name ?? "All locations") : "All locations";
  const tz = activeLocId ? tzOf(activeLocId) : browserTimeZone();
  const date = now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: tz });
  const where = (id: string) => (activeLocId ? undefined : locations.find((l) => l.id === id)?.name);
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  if (!activeOrg) return null;

  return (
    <Screen onRefresh={() => qc.invalidateQueries()}>
      <Greeting firstName={profile?.firstName} date={date} organization={locName} />
      {activeOrg.role !== "owner" && <AvailabilityNudge />}
      <SwapRequestsPrompt orgId={orgId} />

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <StatTile icon="users" tone="acc" label="On shift today" value={String(stats.peopleToday)} detail={stats.shiftsToday ? `${plural(stats.shiftsToday, "shift")} · ${stats.onNow.length} on now` : "No shifts today"} />
        <StatTile icon="clipboard" tone="amber" label="Pending requests" value={String(pending)} detail={pending ? "Tap to review" : "Nothing to review"} onPress={() => router.push("/requests")} />
        <StatTile
          icon="calendar"
          tone="blue"
          label="Shifts this week"
          value={String(stats.shiftsThisWeek)}
          detail={stats.shiftsThisWeek === 0 ? "Add shifts to get started" : stats.draftsThisWeek ? `${plural(stats.draftsThisWeek, "draft")} to publish` : "All published"}
          onPress={() => router.push("/schedule")}
        />
        <StatTile icon="alert-circle" tone="red" label="Open shifts" value={String(stats.openThisWeek)} detail={stats.openThisWeek ? "This week, nobody assigned" : "Everything's covered"} onPress={() => router.push("/schedule")} />
      </View>

      <SectionTitle title="On shift now" hint={`Live · ${locName}`} />
      {isLoading ? <Loading /> : (
        <Card padded={false}>
          {stats.onNow.length === 0
            ? <Text variant="small" color="tx3" style={{ padding: 14 }}>No one is on shift right now.</Text>
            : stats.onNow.map((s, i) => <ShiftListRow key={s.id} shift={s} tz={tzOf(s.locationId)} subtitle={where(s.locationId)} now={now} first={i === 0} />)}
        </Card>
      )}

      <SectionTitle title="Today's schedule" hint={locName} />
      {isLoading ? <Loading /> : (
        <Card padded={false}>
          {stats.todaySchedule.length === 0
            ? <Text variant="small" color="tx3" style={{ padding: 14 }}>Nothing scheduled today.</Text>
            : stats.todaySchedule.map((s, i) => <ShiftListRow key={s.id} shift={s} tz={tzOf(s.locationId)} subtitle={where(s.locationId)} now={now} first={i === 0} />)}
        </Card>
      )}
    </Screen>
  );
}
