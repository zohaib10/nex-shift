import { View } from "react-native";
import { Field } from "@/components/ui/Field";
import { TextField } from "@/components/ui/TextField";
import { EXAMPLE_ADDRESS, type ExampleAddress, type LocationErrors, type LocationValues } from "../utils/locationForm";

/**
 * Name and address of a location. `timezoneHint` ("Central Time · from ZIP
 * 94704") shows under the ZIP once the backend has worked it out.
 * `example` is the placeholder city, state and ZIP.
 */
export function LocationFields({
  values,
  errors,
  timezoneHint,
  onChange,
  example = EXAMPLE_ADDRESS.addLocation,
}: {
  values: LocationValues;
  errors: LocationErrors;
  timezoneHint: string;
  onChange: (field: keyof LocationValues, value: string) => void;
  example?: ExampleAddress;
}) {
  return (
    <>
      <Field label="Location name" required error={errors.name}>
        <TextField value={values.name} onChangeText={(v) => onChange("name", v)} placeholder="e.g. Downtown Clinic" />
      </Field>
      <Field label="Street address" required error={errors.address}>
        <TextField value={values.address} onChangeText={(v) => onChange("address", v)} placeholder="123 Main St" autoComplete="street-address" textContentType="streetAddressLine1" />
      </Field>
      <Field label="City" required error={errors.city}>
        <TextField value={values.city} onChangeText={(v) => onChange("city", v)} placeholder={example.city} textContentType="addressCity" />
      </Field>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ width: 96 }}>
          <Field label="State" required error={errors.state}>
            <TextField
              value={values.state}
              onChangeText={(v) => onChange("state", v.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase())}
              placeholder={example.state}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={2}
              textContentType="addressState"
            />
          </Field>
        </View>
        <View style={{ flex: 1 }}>
          <Field label="ZIP" required error={errors.zip} hint={timezoneHint || null}>
            <TextField
              value={values.zip}
              onChangeText={(v) => onChange("zip", v.replace(/\D/g, "").slice(0, 5))}
              placeholder={example.zip}
              keyboardType="number-pad"
              maxLength={5}
              textContentType="postalCode"
            />
          </Field>
        </View>
      </View>
    </>
  );
}
