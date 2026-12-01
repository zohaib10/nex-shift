"use client";

import * as React from "react";
import { Menu } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useSidebar } from "@/context/SidebarContext";

/** The bar across the top of every dashboard page: title, context, actions. */
export function Topbar({
  title,
  subtitle,
  subtitleDesktopOnly = false,
  children,
}: {
  title: string;
  /** Shown after a dot, e.g. the selected location or org. */
  subtitle?: string | null;
  /** Hide the subtitle on phones, for pages that already show it in the content (e.g. the greeting). */
  subtitleDesktopOnly?: boolean;
  /** Extra actions, shown left of the theme toggle. */
  children?: React.ReactNode;
}) {
  const { setOpen } = useSidebar();
  return (
    <div className="h-[50px] shrink-0 flex items-center justify-between gap-[10px] px-[12px] md:px-[22px] bg-nav backdrop-blur-[18px] border-b border-brd">
      <div className="flex items-center gap-[7px] min-w-0">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          className="md:hidden w-[32px] h-[32px] -ml-[4px] rounded-[8px] flex items-center justify-center text-tx2 bg-transparent border-none cursor-pointer hover:bg-surf2 shrink-0"
        >
          <Menu className="w-[17px] h-[17px]" strokeWidth={2} />
        </button>
        <span className="text-[0.92rem] font-[600] tracking-[-0.02em] text-tx shrink-0">{title}</span>
        {subtitle && (
          <span className={`${subtitleDesktopOnly ? "hidden md:flex" : "flex"} items-center gap-[7px] min-w-0`}>
            <span className="text-tx3 text-[0.75rem]">·</span>
            <span className="text-[0.8rem] text-tx2 truncate">{subtitle}</span>
          </span>
        )}
      </div>
      <div className="flex gap-[7px] items-center shrink-0">
        <ThemeToggle compact />
        {children}
      </div>
    </div>
  );
}
