import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useOrg } from "@/context/OrgContext";
import { Button } from "@/components/ui/Button";
import { dashboardKind } from "@/lib/roles";
import { apiErrorMessage } from "@/lib/api";
import { Screen } from "@/components/ui/Screen";
import { EmptyState, ErrorText, Loading } from "@/components/ui/States";
import { ManagerHome } from "./ManagerHome";
import { StaffHome } from "./StaffHome";

/** Managers and admins get the at-a-glance dashboard; staff get their shifts. */
export function HomeTab() {
  const { activeOrg, isLoading, error } = useOrg();
  const qc = useQueryClient();
  if (isLoading) return <Screen><Loading /></Screen>;
  if (error) return <Screen><ErrorText message={apiErrorMessage(error, "Couldn't load your organization.")} /></Screen>;
  if (!activeOrg) {
    return (
      <Screen onRefresh={() => qc.invalidateQueries({ queryKey: ["orgs"] })}>
        <EmptyState
          icon="briefcase"
          title="You're not in an organization yet"
          hint="Set up your practice to start scheduling. If your clinic invited you, open the invite link from your email, then pull down here to refresh."
        />
        <Button icon="plus" label="Set up your organization" onPress={() => router.push("/onboarding")} />
      </Screen>
    );
  }
  return dashboardKind(activeOrg) === "staff" ? <StaffHome /> : <ManagerHome />;
}
