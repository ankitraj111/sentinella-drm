"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export type SentinellaTheme = "dark" | "light";

export function useSentinellaTheme(): SentinellaTheme {
  const [theme, setTheme] = useState<SentinellaTheme>("dark");

  useEffect(() => {
    const sync = () => {
      const isDark = document.documentElement.classList.contains("dark");
      setTheme(isDark ? "dark" : "light");
    };
    const t = setTimeout(sync, 0);
    window.addEventListener("sentinella-theme-change", sync);
    return () => {
      clearTimeout(t);
      window.removeEventListener("sentinella-theme-change", sync);
    };
  }, []);

  return theme;
}

export function ThemeToggle() {
  const theme = useSentinellaTheme();

  function toggleTheme() {
    const next: SentinellaTheme = theme === "dark" ? "light" : "dark";
    document.documentElement.classList.toggle("dark", next === "dark");
    try {
      window.localStorage.setItem("sentinella_theme", next);
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event("sentinella-theme-change"));
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
      title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white/90 px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.09] transition cursor-pointer"
    >
      {theme === "dark" ? (
        <>
          <Sun className="h-3.5 w-3.5 text-amber-400" />
          <span className="hidden sm:inline">Light</span>
        </>
      ) : (
        <>
          <Moon className="h-3.5 w-3.5 text-indigo-600" />
          <span className="hidden sm:inline">Dark</span>
        </>
      )}
    </button>
  );
}
