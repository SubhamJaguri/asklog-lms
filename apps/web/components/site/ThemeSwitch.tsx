"use client";

import type { Appearance } from "@asklog-lms/design";
import { useEffect, useState } from "react";
import { FilterChip } from "@/components/ui/Chip";
import { APPEARANCE_KEY, applyTheme } from "@/lib/appearanceScript";

const LABELS: Record<Appearance, string> = { system: "System", light: "Light", dark: "Dark" };

/** Pins the theme for this browser, or leaves it to the system. */
export function ThemeSwitch() {
  const [theme, setTheme] = useState<Appearance>("system");

  useEffect(() => {
    const t = document.documentElement.dataset.theme;
    if (t === "light" || t === "dark") setTheme(t);
  }, []);

  function choose(next: Appearance) {
    setTheme(next);
    applyTheme(next);
    try {
      if (next === "system") localStorage.removeItem(APPEARANCE_KEY);
      else localStorage.setItem(APPEARANCE_KEY, next);
    } catch {
      // Storage can be blocked; the choice still applies to this page.
    }
  }

  return (
    <div role="group" aria-label="Theme" style={{ display: "flex", gap: 8 }}>
      {(Object.keys(LABELS) as Appearance[]).map((t) => (
        <FilterChip key={t} selected={theme === t} onClick={() => choose(t)}>
          {LABELS[t]}
        </FilterChip>
      ))}
    </div>
  );
}
