import * as React from "react";
import type { OrgLocation } from "@/context/OrgContext";
import { Screen } from "@/components/ui/Screen";
import { Segmented } from "@/components/ui/Segmented";
import { useQueryClient } from "@tanstack/react-query";
import { MyShiftHistory } from "./MyShiftHistory";
import { MyWeekShifts } from "./MyWeekShifts";

type Tab = "upcoming" | "history";

/** The Schedule tab for someone who doesn't manage the selected location: their weeks ahead, and past shifts. */
export function MySchedule({ orgId, locations, locationId }: { orgId: string; locations: OrgLocation[]; locationId: string | null }) {
  const [tab, setTab] = React.useState<Tab>("upcoming");
  const qc = useQueryClient();
  return (
    <Screen onRefresh={() => qc.invalidateQueries({ queryKey: ["shifts", orgId] })}>
      <Segmented options={[{ value: "upcoming", label: "Upcoming" }, { value: "history", label: "History" }]} value={tab} onChange={setTab} />
      {tab === "upcoming" ? (
        <MyWeekShifts orgId={orgId} locations={locations} locationId={locationId} />
      ) : (
        <MyShiftHistory orgId={orgId} locations={locations} locationId={locationId} />
      )}
    </Screen>
  );
}
