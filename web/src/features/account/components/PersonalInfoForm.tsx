"use client";

import * as React from "react";
import { Lock, Mail, Phone, User } from "lucide-react";
import { IconField, iconInputClass } from "@/features/auth/components/IconField";
import { formatPhoneDisplay, formatPhoneInput, isValidPhone } from "@/features/auth/utils/phone";
import { apiMessage, useUpdateProfile, type Profile } from "../hooks/useProfile";
import { SaveRow } from "./SaveRow";

/** The fields and Save for Settings → Personal information. Mounted once the profile has loaded. */
export function PersonalInfoForm({ profile }: { profile: Profile }) {
  const update = useUpdateProfile();
  const [firstName, setFirstName] = React.useState(profile.firstName);
  const [lastName, setLastName] = React.useState(profile.lastName);
  const [phone, setPhone] = React.useState(formatPhoneDisplay(profile.phoneNumber) ?? "");
  const [errors, setErrors] = React.useState<{ firstName?: string; lastName?: string; phone?: string }>({});
  const [saved, setSaved] = React.useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const found: typeof errors = {};
    if (!firstName.trim()) found.firstName = "Please enter your first name";
    if (!lastName.trim()) found.lastName = "Please enter your last name";
    if (phone.trim() && !isValidPhone(phone)) found.phone = "Please enter a valid US phone number";
    setErrors(found);
    setSaved(false);
    if (Object.keys(found).length || update.isPending) return;
    update.mutate(
      { firstName: firstName.trim(), lastName: lastName.trim(), phoneNumber: phone.trim() },
      { onSuccess: () => setSaved(true) }
    );
  }

  const edit = (set: (v: string) => void, field: keyof typeof errors) => (v: string) => {
    set(v);
    setSaved(false);
    setErrors((p) => ({ ...p, [field]: undefined }));
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-[14px]">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-[14px]">
        <IconField label="First name" icon={User} error={errors.firstName}>
          <input value={firstName} onChange={(e) => edit(setFirstName, "firstName")(e.target.value)} autoComplete="given-name" className={iconInputClass(!!errors.firstName)} />
        </IconField>
        <IconField label="Last name" icon={User} error={errors.lastName}>
          <input value={lastName} onChange={(e) => edit(setLastName, "lastName")(e.target.value)} autoComplete="family-name" className={iconInputClass(!!errors.lastName)} />
        </IconField>
      </div>
      <IconField label="Email address" icon={Mail} trailing={<Lock aria-label="Can't be changed" className="absolute right-[13px] top-1/2 -translate-y-1/2 w-[14px] h-[14px] text-tx3" />}>
        <input value={profile.email} readOnly aria-readonly className={`${iconInputClass(false, true)} text-tx2 cursor-not-allowed`} />
      </IconField>
      <IconField label="Phone number" icon={Phone} error={errors.phone}>
        <input
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="(555) 000-0000"
          value={phone}
          onChange={(e) => edit(setPhone, "phone")(formatPhoneInput(e.target.value))}
          className={iconInputClass(!!errors.phone)}
        />
      </IconField>
      <SaveRow saving={update.isPending} saved={saved} error={apiMessage(update.error, "Couldn't save your details. Try again.")} />
    </form>
  );
}
