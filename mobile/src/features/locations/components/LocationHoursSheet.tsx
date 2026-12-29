import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Sheet } from "@/components/ui/Sheet";
import { ErrorText } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { apiErrorMessage } from "@/lib/api";
import type { OrgLocation } from "@/context/OrgContext";
import { DEFAULT_WEEK, dayError, toDraft, toWindows, type DraftWeek } from "@/lib/weekly-hours/draft";
import { WEEKDAY_NAMES } from "@/lib/weekly-hours/minutes";
import { WeekdayHoursRow } from "@/features/availability/components/WeekdayHoursRow";
import { useSetLocationHours } from "../hooks/useSetLocationHours";

/**
 * When a location is open each week, in its time zone. Open time with nobody
 * on a published shift shows as a coverage gap. Mirrors web's LocationHoursPanel;
 * the day rows are the Availability tab's.
 */
export function LocationHoursSheet({ visible, onClose, orgId, location }: { visible: boolean; onClose: () => void; orgId: string; location: OrgLocation }) {
  const qc = useQueryClient();
  const save = useSetLocationHours(orgId);
  const [week, setWeek] = React.useState<DraftWeek>(location.hours?.length ? toDraft(location.hours) : DEFAULT_WEEK);
  const errors = week.map(dayError);
  const invalid = errors.some(Boolean);
  const [expanded, setExpanded] = React.useState<number | null>(null);

  function close() {
    if (save.isPending) return;
    save.reset();
    onClose();
  }

  function submit() {
    if (invalid || save.isPending) return;
    save.mutate(
      { locationId: location.id, windows: toWindows(week) },
      {
        onSuccess: async () => {
          await qc.invalidateQueries({ queryKey: ["orgs"] });
          close();
        },
      }
    );
  }

  return (
    <Sheet visible={visible} onClose={close} title={`${location.name} hours`} footer={<Button label="Save hours" onPress={submit} loading={save.isPending} disabled={invalid} />}>
      <Text variant="small" color="tx2">
        When it&apos;s open each week{location.timezone ? "" : " (add its address to set the time zone)"}. Any open time with nobody on a published shift shows as a coverage gap. Leave a day empty when it&apos;s closed.
      </Text>
      <Card padded={false}>
        {WEEKDAY_NAMES.map((name, d) => (
          <WeekdayHoursRow
            key={name}
            name={name}
            ranges={week[d]}
            error={errors[d]}
            first={d === 0}
            expanded={expanded === d}
            onToggleExpanded={(open) => setExpanded((open ?? expanded !== d) ? d : null)}
            onChange={(ranges) => setWeek((prev) => prev.map((r, i) => (i === d ? ranges : r)))}
          />
        ))}
      </Card>
      <ErrorText message={save.error ? apiErrorMessage(save.error, "Couldn't save the hours. Try again.") : null} />
    </Sheet>
  );
}
