"use client";

import { usePathname, useRouter } from "next/navigation";
import type { NavEntry } from "../../nav";
import { useOrg } from "@/context/OrgContext";
import { useNeedsAvailability } from "@/features/availability/hooks/useAvailability";
import { useDashboardCards } from "@/features/settings/hooks/usePreferences";
import { NavItem } from "./NavItem";

/** A labelled group of sidebar links. Renders nothing when empty. */
export function NavSection({ title, items, first = false }: { title: string; items: NavEntry[]; first?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const { activeOrg } = useOrg();
  const cards = useDashboardCards();
  // Follows the dashboard reminder: never for owners, gone once availability is set or the reminder is hidden.
  const needsAvailability =
    useNeedsAvailability() && activeOrg?.role !== "owner" && cards.ready && !cards.isHidden("availabilityReminder");
  if (items.length === 0) return null;

  return (
    <>
      <div className={`text-[0.58rem] font-[600] tracking-[0.09em] uppercase text-tx3 px-[9px] pb-[4px] ${first ? "pt-[6px]" : "pt-[10px]"}`}>
        {title}
      </div>
      {items.map((item) => (
        <NavItem
          key={item.href}
          label={item.label}
          icon={item.icon}
          active={pathname === item.href}
          onClick={item.ready ? () => router.push(item.href) : undefined}
          dot={item.href === "/dashboard/availability" && needsAvailability ? "Availability not set yet" : undefined}
        />
      ))}
    </>
  );
}
