"use client";

import { useEffect, useState } from "react";
import { FilterChip } from "@/components/ui/Chip";
import { onShortcutChange, setShortcutEnabled, shortcutEnabled } from "@/lib/shortcuts";

/** Turns the "/" search shortcut on or off for this browser. */
export function ShortcutSwitch() {
  const [on, setOn] = useState(true);

  useEffect(() => {
    const update = () => setOn(shortcutEnabled());
    update();
    return onShortcutChange(update);
  }, []);

  return (
    <FilterChip selected={on} onClick={() => setShortcutEnabled(!on)}>
      Press / to search
    </FilterChip>
  );
}
