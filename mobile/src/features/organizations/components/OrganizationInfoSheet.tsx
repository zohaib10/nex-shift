import * as React from "react";
import type { UserOrg } from "@/context/OrgContext";
import { apiErrorMessage } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { ErrorText } from "@/components/ui/States";
import { formatPhoneDisplay, isValidPhone } from "@/features/auth/utils/phone";
import { OrgDetailsStep, type OrgDetailsValues } from "@/features/onboarding/components/OrgDetailsStep";
import { useUpdateOrganization } from "../hooks/useUpdateOrganization";

type Errors = { orgName?: string; orgType?: string; orgPhone?: string };

/**
 * Organization settings → Organization information: name, industry, phone
 * and website, the fields from onboarding. Owners and admins (the backend
 * checks). Mount it only while open, so it starts from the saved details.
 */
export function OrganizationInfoSheet({ org, onClose }: { org: UserOrg; onClose: () => void }) {
  const update = useUpdateOrganization(org.id);
  const [values, setValues] = React.useState<OrgDetailsValues>({
    orgName: org.name,
    orgType: org.type ?? "",
    orgTypeOther: org.typeOther ?? "",
    orgPhone: formatPhoneDisplay(org.phone) ?? "",
    orgWebsite: org.website ?? "",
  });
  const [errors, setErrors] = React.useState<Errors>({});
  const close = () => !update.isPending && onClose();

  function save() {
    const found: Errors = {};
    if (!values.orgName.trim()) found.orgName = "Organization name is required";
    if (!values.orgType) found.orgType = "Please select your industry type";
    if (values.orgPhone.trim() && !isValidPhone(values.orgPhone)) found.orgPhone = "Please enter a valid US phone number";
    setErrors(found);
    if (Object.keys(found).length || update.isPending) return;
    update.mutate(
      {
        name: values.orgName.trim(),
        type: values.orgType,
        typeOther: values.orgTypeOther.trim(),
        phone: values.orgPhone.trim(),
        website: values.orgWebsite.trim(),
      },
      { onSuccess: onClose }
    );
  }

  return (
    <Sheet visible onClose={close} title="Organization information" footer={<Button label="Save changes" onPress={save} loading={update.isPending} />}>
      <OrgDetailsStep
        values={values}
        errors={errors}
        onChange={(field, value) => {
          setValues((p) => ({ ...p, [field]: value }));
          setErrors((p) => ({ ...p, [field]: undefined }));
        }}
      />
      <ErrorText message={errors.orgPhone ?? (update.error ? apiErrorMessage(update.error, "Couldn't save the organization. Try again.") : null)} />
    </Sheet>
  );
}
