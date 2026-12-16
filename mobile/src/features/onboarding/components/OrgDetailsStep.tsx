import { Field } from "@/components/ui/Field";
import { OptionPicker } from "@/components/ui/OptionPicker";
import { TextField } from "@/components/ui/TextField";
import { INDUSTRY_OPTIONS, OTHER_INDUSTRY } from "../utils/industries";

export interface OrgDetailsValues {
  orgName: string;
  orgType: string;
  orgTypeOther: string;
  orgPhone: string;
  orgWebsite: string;
}

/** Step 1: the organization. Mirrors web's OrgDetailsStep. */
export function OrgDetailsStep({
  values,
  errors,
  onChange,
}: {
  values: OrgDetailsValues;
  errors: { orgName?: string; orgType?: string };
  onChange: (field: keyof OrgDetailsValues, value: string) => void;
}) {
  return (
    <>
      <Field label="Organization name" required error={errors.orgName}>
        <TextField value={values.orgName} onChangeText={(v) => onChange("orgName", v)} placeholder="e.g. Greenfield Medical Center" textContentType="organizationName" />
      </Field>
      <Field label="Industry" required error={errors.orgType}>
        <OptionPicker
          title="Industry"
          value={values.orgType}
          onChange={(v) => onChange("orgType", v)}
          placeholder="Select your industry"
          options={INDUSTRY_OPTIONS.map((o) => ({ value: o, label: o }))}
        />
      </Field>
      {values.orgType === OTHER_INDUSTRY && (
        <Field label="Describe your practice">
          <TextField value={values.orgTypeOther} onChangeText={(v) => onChange("orgTypeOther", v)} placeholder="e.g. Pediatric Sports Medicine" />
        </Field>
      )}
      <Field label="Phone" hint="Optional">
        <TextField value={values.orgPhone} onChangeText={(v) => onChange("orgPhone", v)} placeholder="+1 (555) 000-0000" keyboardType="phone-pad" />
      </Field>
      <Field label="Website" hint="Optional">
        <TextField
          value={values.orgWebsite}
          onChangeText={(v) => onChange("orgWebsite", v)}
          placeholder="https://yourclinic.com"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
      </Field>
    </>
  );
}
