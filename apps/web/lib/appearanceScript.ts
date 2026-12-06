/*
 * Kept apart from components/site/ThemeSwitch.tsx (client only) so the root
 * layout, a server component, can run it before the first paint.
 */
import type { Appearance } from "@asklog-lms/design";

export const APPEARANCE_KEY = "asklog-learn.appearance";

/**
 * Draws the page in a theme: the attribute the stylesheet reads (none
 * follows the system). It is also the script run before the first paint,
 * so it must stay self-contained.
 */
export function applyTheme(theme: Appearance): void {
  const root = document.documentElement;
  if (theme === "system") delete root.dataset.theme;
  else root.dataset.theme = theme;
}

/** A theme chosen in this browser applies before the first paint. */
export const APPEARANCE_SCRIPT = `(function(){var apply=${applyTheme.toString()};try{var t=localStorage.getItem(${JSON.stringify(APPEARANCE_KEY)});if(t==="light"||t==="dark")apply(t)}catch(e){}})()`;
