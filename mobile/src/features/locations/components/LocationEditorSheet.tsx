import * as React from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Sheet } from "@/components/ui/Sheet";
import { ErrorText } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { apiErrorMessage } from "@/lib/api";
import type { OrgLocation } from "@/context/OrgContext";
import { useColors } from "@/theme/useColors";
import { timezoneErrorMessage, timezoneHint, useTimezone } from "@/features/onboarding/hooks/useTimezone";
import { useSaveLocation } from "../hooks/useSaveLocation";
import { EMPTY_LOCATION, validateLocation, type LocationErrors, type LocationValues } from "../utils/locationForm";
import { LocationFields } from "./LocationFields";

const fromLocation = (l: OrgLocation): LocationValues => ({
  name: l.name,
  address: l.address ?? "",
  city: l.city ?? "",
  state: l.state ?? "",
  zip: l.zip ?? "",
});

/** Add a location, or edit one's name and address. Mirrors web's LocationPanel. */
export function LocationEditorSheet({
  visible,
  onClose,
  orgId,
  location,
}: {
  visible: boolean;
  onClose: () => void;
  orgId: string;
  /** Omit to add a new location. */
  location?: OrgLocation | null;
}) {
  const c = useColors();
  const save = useSaveLocation(orgId);
  const [values, setValues] = React.useState<LocationValues>(location ? fromLocation(location) : EMPTY_LOCATION);
  const [errors, setErrors] = React.useState<LocationErrors>({});
  const { data: tz, error: tzError } = useTimezone(values.state, values.city, values.zip);
  const tzProblem = timezoneErrorMessage(tzError);

  function close() {
    if (save.isPending) return;
    save.reset();
    setErrors({});
    onClose();
  }

  function submit() {
    const found = validateLocation(values, tzProblem);
    setErrors(found);
    if (Object.keys(found).length || save.isPending) return;
    save.mutate({ locationId: location?.id, values }, { onSuccess: close });
  }

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title={location ? "Edit location" : "Add location"}
      footer={<Button label={location ? "Save changes" : "Add location"} onPress={submit} loading={save.isPending} />}
    >
      {location && !location.timezone && (
        <Card style={{ borderColor: c.amber }}>
          <Text variant="small">This location has no time zone yet. Add its address so shift times and emails show the clinic&apos;s local time.</Text>
        </Card>
      )}
      <LocationFields
        values={values}
        errors={errors}
        timezoneHint={tzProblem ? "" : timezoneHint(tz, values.zip)}
        onChange={(field, value) => {
          setValues((prev) => ({ ...prev, [field]: value }));
          setErrors((prev) => ({ ...prev, [field]: undefined }));
        }}
      />
      <ErrorText message={save.error ? apiErrorMessage(save.error, "Couldn't save the location. Try again.") : null} />
    </Sheet>
  );
}
