import * as React from "react";
import { AppState } from "react-native";
import { usePathname } from "expo-router";
import { useOrg } from "@/context/OrgContext";
import { flushAnalytics, screenAction, screenName, track } from "@/lib/analytics";

/**
 * Signed in only (in (app)/_layout): the app opened, going to the
 * background and back, and each screen opened (once per change of screen,
 * not per render), with the organization and location in view. Flushes as
 * the app goes to the background. Renders nothing.
 */
export function ActivityTracker() {
  const pathname = usePathname();
  const { activeOrg, activeLocId, isLoading } = useOrg();
  const previous = React.useRef<string | null>(null);
  const orgRef = React.useRef<string | undefined>(undefined);
  React.useEffect(() => {
    orgRef.current = activeOrg?.id;
  }, [activeOrg?.id]);

  React.useEffect(() => {
    track("APP_OPENED");
    let last = AppState.currentState;
    const sub = AppState.addEventListener("change", (next) => {
      if (next === last) return;
      if (next === "active") track("APP_FOREGROUNDED", { organizationId: orgRef.current });
      else if (last === "active") {
        track("APP_BACKGROUNDED", { organizationId: orgRef.current });
        void flushAnalytics();
      }
      last = next;
    });
    return () => sub.remove();
  }, []);

  React.useEffect(() => {
    const screen = screenName(pathname);
    // Wait for the organization, so the first screen is attributed to it.
    if (isLoading || previous.current === screen) return;
    track(screenAction(pathname), {
      organizationId: activeOrg?.id,
      locationId: activeLocId,
      metadata: { screen, previousScreen: previous.current ?? undefined },
    });
    previous.current = screen;
  }, [pathname, isLoading, activeOrg?.id, activeLocId]);

  return null;
}
