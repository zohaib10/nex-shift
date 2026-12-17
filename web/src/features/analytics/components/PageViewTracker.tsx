"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { useOrg } from "@/context/OrgContext";
import { pageAction, track } from "@/lib/analytics";

/**
 * Records one event per dashboard page the person opens (not per render):
 * the page, the one before it, and the organization and location in view.
 * Renders nothing.
 */
export function PageViewTracker() {
  const pathname = usePathname();
  const { activeOrg, activeLocId, isLoading } = useOrg();
  const previous = React.useRef<string | null>(null);

  React.useEffect(() => {
    // Wait for the organization, so the first view is attributed to it.
    if (isLoading || !pathname || previous.current === pathname) return;
    track(pageAction(pathname), {
      organizationId: activeOrg?.id,
      locationId: activeLocId,
      metadata: { screen: pathname.slice(0, 80), previousScreen: previous.current?.slice(0, 80) },
    });
    previous.current = pathname;
  }, [pathname, isLoading, activeOrg?.id, activeLocId]);

  return null;
}
