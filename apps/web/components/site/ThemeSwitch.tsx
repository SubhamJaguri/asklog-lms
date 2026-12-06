"use client";

import { useEffect, useState } from "react";
import { FilterChip } from "@/components/ui/Chip";

type Theme = "system" | "light" | "dark";

/** Pins the theme for this browser, or leaves it to the system. */
export function ThemeSwitch() {
  const [theme, setTheme] = useState<Theme>("system");

  useEffect(() => {
    const t = document.documentElement.dataset.theme;
    if (t === "light" || t === "dark") setTheme(t);
  }, []);

  function choose(next: Theme) {
    setTheme(next);
    const root = document.documentElement;
    try {
      if (next === "system") {
        delete root.dataset.theme;
        localStorage.removeItem("theme");
      } else {
        root.dataset.theme = next;
        localStorage.setItem("theme", next);
      }
    } catch {
      // Storage can be blocked; the choice still applies to this page.
    }
  }

  return (
    <div role="group" aria-label="Theme" style={{ display: "flex", gap: 8 }}>
      {(["system", "light", "dark"] as const).map((t) => (
        <FilterChip key={t} selected={theme === t} onClick={() => choose(t)}>
          {t === "system" ? "System" : t === "light" ? "Light" : "Dark"}
        </FilterChip>
      ))}
    </div>
  );
}
