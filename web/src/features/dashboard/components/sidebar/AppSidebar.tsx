"use client";

import { useOrg } from "@/context/OrgContext";
import { useSidebar } from "@/context/SidebarContext";
import { dashboardKind } from "@/lib/roles";
import { NAV_MAIN, NAV_MANAGE } from "../../nav";
import { OrgSwitcher } from "./OrgSwitcher";
import { SidebarLocations } from "./SidebarLocations";
import { NavSection } from "./NavSection";
import { LogoutButton } from "./LogoutButton";

export function AppSidebar() {
  const { activeOrg } = useOrg();
  const audience = dashboardKind(activeOrg);
  const { open, setOpen } = useSidebar();

  // Below md it's a drawer over the page, opened from the Topbar's menu button.
  return (
    <>
    <div
      onClick={() => setOpen(false)}
      aria-hidden="true"
      className={`md:hidden fixed inset-0 bg-black/40 z-[44] transition-opacity duration-300 ${open ? "opacity-100" : "opacity-0 pointer-events-none"}`}
    />
    <aside
      className={`fixed inset-y-0 left-0 z-[45] w-[264px] max-w-[85vw] shadow-2xl transition-[transform,visibility] duration-300 ease-[cubic-bezier(.22,1,.36,1)] ${open ? "translate-x-0 visible" : "-translate-x-full invisible"} md:static md:z-auto md:w-[224px] md:max-w-none md:shadow-none md:translate-x-0 md:visible md:transition-none shrink-0 flex flex-col h-full overflow-hidden bg-bg border-r border-brd`}
    >
      <OrgSwitcher />
      <SidebarLocations />
      <nav className="flex-1 overflow-y-auto p-[10px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <NavSection title="Main" items={NAV_MAIN.filter((i) => i.for.includes(audience))} first />
        <NavSection title="Manage" items={NAV_MANAGE.filter((i) => i.for.includes(audience))} />
      </nav>
      <LogoutButton />
    </aside>
    </>
  );
}
