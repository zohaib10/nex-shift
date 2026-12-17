"use client";

import { useProfile } from "../hooks/useProfile";
import { PersonalInfoForm } from "./PersonalInfoForm";
import { SettingsSection } from "./SettingsSection";

/** Settings → Personal information: your name and phone. The email is shown, not edited. */
export function PersonalInfoSettings() {
  const { data: profile } = useProfile();
  return (
    <SettingsSection title="Personal information" subtitle="Your name and phone number, as your team sees them">
      {profile ? <PersonalInfoForm key={profile.id} profile={profile} /> : <div className="h-[220px]" />}
    </SettingsSection>
  );
}
