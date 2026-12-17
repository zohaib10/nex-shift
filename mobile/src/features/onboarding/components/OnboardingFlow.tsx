import * as React from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useOrg } from "@/context/OrgContext";
import { canCreateOrg } from "@/lib/roles";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Screen } from "@/components/ui/Screen";
import { EmptyState, ErrorText } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { LocationFields } from "@/features/locations/components/LocationFields";
import { EMPTY_LOCATION, EXAMPLE_ADDRESS, validateLocation, type LocationErrors, type LocationValues } from "@/features/locations/utils/locationForm";
import { useCreateOrg } from "../hooks/useCreateOrg";
import { timezoneErrorMessage, timezoneHint, useTimezone } from "../hooks/useTimezone";
import { useValidatePromo } from "../hooks/useValidatePromo";
import { InviteTeamStep } from "./InviteTeamStep";
import { OrgDetailsStep, type OrgDetailsValues } from "./OrgDetailsStep";
import { ReviewStep, type AppliedPromo } from "./ReviewStep";
import { StepProgress } from "./StepProgress";

const EMPTY_ORG: OrgDetailsValues = { orgName: "", orgType: "", orgTypeOther: "", orgPhone: "", orgWebsite: "" };
const TITLES = [
  { title: "Your organization", subtitle: "Tell us about your practice." },
  { title: "First location", subtitle: "Its address sets the time zone shifts are shown in." },
  { title: "Invite your team", subtitle: "Optional: you can do this later." },
  { title: "Review", subtitle: "Check everything, then create your organization." },
];

/**
 * Create an organization with its first location, optionally inviting staff.
 * The web wizard's steps and rules (web/src/features/onboarding), in one
 * screen. Owners and admins can add more organizations; staff and managers
 * can't create one (the backend refuses too).
 */
export function OnboardingFlow() {
  const qc = useQueryClient();
  const { orgs, setActiveOrgId } = useOrg();
  const adding = orgs.length > 0;
  const [step, setStep] = React.useState(1);
  const [org, setOrg] = React.useState<OrgDetailsValues>(EMPTY_ORG);
  const [orgErrors, setOrgErrors] = React.useState<{ orgName?: string; orgType?: string }>({});
  const [location, setLocation] = React.useState<LocationValues>(EMPTY_LOCATION);
  const [locationErrors, setLocationErrors] = React.useState<LocationErrors>({});
  const [emails, setEmails] = React.useState<string[]>([]);
  const [promoInput, setPromoInput] = React.useState("");
  const [promo, setPromo] = React.useState<AppliedPromo | null>(null);
  const [promoError, setPromoError] = React.useState<string | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [created, setCreated] = React.useState<{ id: string; name: string; failedInvites: string[] } | null>(null);

  const createOrg = useCreateOrg();
  const validatePromo = useValidatePromo();
  const { data: tz, error: tzError } = useTimezone(location.state, location.city, location.zip);
  const tzProblem = timezoneErrorMessage(tzError);
  const tzHint = tzProblem ? "" : timezoneHint(tz, location.zip);

  if (!canCreateOrg(orgs)) {
    return (
      <Screen>
        <EmptyState icon="lock" title="Ask an admin" hint="Only organization owners and admins can create another organization." />
      </Screen>
    );
  }

  if (created) {
    return (
      <Screen>
        <EmptyState icon="check-circle" title={`${created.name} is ready`} hint="Add opening hours, positions and your team from Me → Management." />
        {created.failedInvites.length > 0 && (
          <Card style={{ gap: 4 }}>
            <Text weight="600">Some invites didn&apos;t send</Text>
            <Text variant="small" color="tx2">{created.failedInvites.join(", ")}. Invite them again from Team.</Text>
          </Card>
        )}
        <Button label="Go to the dashboard" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
      </Screen>
    );
  }

  function next() {
    if (step === 1) {
      const e: typeof orgErrors = {};
      if (!org.orgName.trim()) e.orgName = "Organization name is required";
      if (!org.orgType) e.orgType = "Please select your industry type";
      setOrgErrors(e);
      if (Object.keys(e).length) return;
    }
    if (step === 2) {
      const e = validateLocation(location, tzProblem);
      setLocationErrors(e);
      if (Object.keys(e).length) return;
    }
    setStep((s) => s + 1);
  }

  function applyPromo() {
    const code = promoInput.trim();
    if (!code || validatePromo.isPending) return;
    setPromoError(null);
    validatePromo.mutate(
      { code },
      {
        onSuccess: (data) => {
          if (data.valid && data.promoId && data.maxMembers) setPromo({ id: data.promoId, maxMembers: data.maxMembers, code });
          else setPromoError(data.message ?? "Invalid promo code");
        },
        onError: (err) => setPromoError(err.response?.data?.message || "Couldn't check that code. Try again."),
      }
    );
  }

  function submit() {
    if (createOrg.isPending) return;
    setSubmitError(null);
    createOrg.mutate(
      {
        name: org.orgName.trim(),
        type: org.orgType,
        typeOther: org.orgTypeOther.trim() || undefined,
        phone: org.orgPhone.trim() || undefined,
        website: org.orgWebsite.trim() || undefined,
        locationName: location.name.trim(),
        address: location.address.trim(),
        city: location.city.trim(),
        state: location.state.toUpperCase(),
        zip: location.zip,
        inviteEmails: emails.length ? emails : undefined,
        promoId: promo?.id,
      },
      {
        onSuccess: async (data) => {
          await qc.invalidateQueries({ queryKey: ["orgs"] });
          setActiveOrgId(data.id);
          setCreated({ id: data.id, name: data.name, failedInvites: data.failedInvites });
        },
        onError: (err) => {
          const msg = err.response?.data?.message;
          setSubmitError(!err.response ? "Can't reach the server. Check your connection." : typeof msg === "string" ? msg : "Couldn't create the organization. Try again.");
        },
      }
    );
  }

  const heading = step === 1 && adding ? { title: "Add an organization", subtitle: "Set up another practice you run." } : TITLES[step - 1];

  return (
    <Screen automaticallyAdjustKeyboardInsets>
      <StepProgress step={step} />
      <View>
        <Text variant="title">{heading.title}</Text>
        <Text color="tx2" style={{ marginTop: 2 }}>{heading.subtitle}</Text>
      </View>

      {step === 1 && (
        <OrgDetailsStep
          values={org}
          errors={orgErrors}
          onChange={(field, value) => {
            setOrg((prev) => ({ ...prev, [field]: value }));
            setOrgErrors((prev) => ({ ...prev, [field]: undefined }));
          }}
        />
      )}
      {step === 2 && (
        <LocationFields
          values={location}
          errors={locationErrors}
          timezoneHint={tzHint}
          example={EXAMPLE_ADDRESS.firstLocation}
          onChange={(field, value) => {
            setLocation((prev) => ({ ...prev, [field]: value }));
            setLocationErrors((prev) => ({ ...prev, [field]: undefined }));
          }}
        />
      )}
      {step === 3 && (
        <InviteTeamStep emails={emails} onAdd={(e) => setEmails((prev) => [...prev, e])} onRemove={(e) => setEmails((prev) => prev.filter((x) => x !== e))} />
      )}
      {step === 4 && (
        <ReviewStep
          summary={{ orgName: org.orgName.trim(), locationName: location.name.trim(), timezoneLabel: tzProblem ? "" : (tz?.label ?? ""), inviteCount: emails.length }}
          promo={promo}
          promoInput={promoInput}
          promoError={promoError}
          validatingPromo={validatePromo.isPending}
          onPromoInput={(v) => { setPromoInput(v); setPromoError(null); }}
          onApplyPromo={applyPromo}
          onRemovePromo={() => { setPromo(null); setPromoInput(""); }}
        />
      )}

      <ErrorText message={submitError} />
      <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
        {step > 1 && <Button label="Back" variant="secondary" onPress={() => setStep((s) => s - 1)} disabled={createOrg.isPending} style={{ flex: 1 }} />}
        {step < 4 ? (
          <Button label={step === 3 && emails.length === 0 ? "Skip for now" : "Continue"} onPress={next} style={{ flex: 1 }} />
        ) : (
          <Button label="Create organization" onPress={submit} loading={createOrg.isPending} style={{ flex: 1 }} />
        )}
      </View>
    </Screen>
  );
}
