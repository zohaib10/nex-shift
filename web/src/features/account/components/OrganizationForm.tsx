"use client";

import * as React from "react";
import type { UserOrg } from "@/context/OrgContext";
import { formatPhoneDisplay, isValidPhone } from "@/features/auth/utils/phone";
import { OrgDetailsStep, type OrgDetailsErrors, type OrgDetailsValues } from "@/features/onboarding/components/steps/OrgDetailsStep";
import { useUpdateOrganization } from "../hooks/useUpdateOrganization";
import { apiMessage } from "../hooks/useProfile";
import { SaveRow } from "./SaveRow";

/** The fields and Save for Settings → Organization, starting from the organization's saved details. */
export function OrganizationForm({ org }: { org: UserOrg }) {
  const update = useUpdateOrganization(org.id);
  const [values, setValues] = React.useState<OrgDetailsValues>({
    orgName: org.name,
    orgType: org.type ?? "",
    orgTypeOther: org.typeOther ?? "",
    orgPhone: formatPhoneDisplay(org.phone) ?? "",
    orgWebsite: org.website ?? "",
  });
  const [errors, setErrors] = React.useState<OrgDetailsErrors & { orgPhone?: string }>({});
  const [saved, setSaved] = React.useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const found: typeof errors = {};
    if (!values.orgName.trim()) found.orgName = "Organization name is required";
    if (!values.orgType) found.orgType = "Please select your industry type";
    if (values.orgPhone.trim() && !isValidPhone(values.orgPhone)) found.orgPhone = "Please enter a valid US phone number";
    setErrors(found);
    setSaved(false);
    if (Object.keys(found).length || update.isPending) return;
    update.mutate(
      {
        name: values.orgName.trim(),
        type: values.orgType,
        typeOther: values.orgTypeOther.trim(),
        phone: values.orgPhone.trim(),
        website: values.orgWebsite.trim(),
      },
      { onSuccess: () => setSaved(true) }
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-[14px]">
      <OrgDetailsStep
        values={values}
        errors={errors}
        onChange={(field, value) => {
          setValues((p) => ({ ...p, [field]: value }));
          setErrors((p) => ({ ...p, [field]: undefined }));
          setSaved(false);
        }}
      />
      {errors.orgPhone && <div className="text-[0.72rem] text-red-500 -mt-[8px]">{errors.orgPhone}</div>}
      <SaveRow saving={update.isPending} saved={saved} error={apiMessage(update.error, "Couldn't save the organization. Try again.")} />
    </form>
  );
}
