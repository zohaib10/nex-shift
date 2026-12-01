"use client";

import * as React from "react";
import { usePathname } from "next/navigation";

interface SidebarState {
  /** Whether the sidebar drawer is out. Only used below `md`; from `md` up the sidebar is always shown. */
  open: boolean;
  setOpen: (open: boolean) => void;
}

const SidebarContext = React.createContext<SidebarState>({ open: false, setOpen: () => {} });

/** The dashboard sidebar's drawer state on small screens, shared by the Topbar's menu button and the sidebar. */
export function SidebarProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const pathname = usePathname();

  // Picking a page closes the drawer.
  React.useEffect(() => setOpen(false), [pathname]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const value = React.useMemo(() => ({ open, setOpen }), [open]);
  return <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>;
}

export function useSidebar() {
  return React.useContext(SidebarContext);
}
