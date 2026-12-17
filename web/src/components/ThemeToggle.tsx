"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { Sun, Moon } from "lucide-react";
import { track } from "@/lib/analytics";

/** `compact` matches the 32px action buttons in the dashboard top bar. */
export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  
  React.useEffect(() => setMounted(true), []);

  const box = compact ? "w-[32px] h-[32px] rounded-[8px]" : "w-[38px] h-[38px] rounded-[9px]";
  const icon = compact ? "w-[15px] h-[15px]" : "w-[18px] h-[18px]";

  if (!mounted) return <div className={`${box} bg-transparent shrink-0`} />;

  return (
    <button
      onClick={() => {
        const next = theme === 'dark' ? 'light' : 'dark';
        setTheme(next);
        track("THEME_CHANGED", { metadata: { theme: next } });
      }}
      aria-label="Toggle theme"
      className={`${box} shrink-0 bg-surf2 border border-brd cursor-pointer flex items-center justify-center text-[0.95rem] text-tx2 transition-all duration-300 hover:border-brd2 hover:text-tx`}
    >
      {theme === 'dark' ? <Sun className={icon} /> : <Moon className={icon} />}
    </button>
  );
}
