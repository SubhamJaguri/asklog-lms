"use client";

/*
 * The "/" shortcut that focuses search. One listener for the whole page,
 * however many search fields are mounted: the field that registered last
 * and is on screen takes it. A character-key shortcut must be possible to
 * turn off (WCAG 2.1.4), so the choice is kept in this browser.
 */

export const SHORTCUT_KEY = "asklog-learn.search-shortcut";

type Target = () => HTMLInputElement | null;

const targets: Target[] = [];
const listeners = new Set<() => void>();

/** The choice made on this page, which wins over storage that may be blocked. */
let chosen: boolean | null = null;

export function shortcutEnabled(): boolean {
  if (chosen !== null) return chosen;
  try {
    return localStorage.getItem(SHORTCUT_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setShortcutEnabled(on: boolean): void {
  chosen = on;
  try {
    if (on) localStorage.removeItem(SHORTCUT_KEY);
    else localStorage.setItem(SHORTCUT_KEY, "off");
  } catch {
    // Storage can be blocked; the choice then lasts for this page.
  }
  listeners.forEach((notify) => notify());
}

/** Called when the setting changes; returns the unsubscribe. */
export function onShortcutChange(notify: () => void): () => void {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

function typingIn(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
}

function onKey(e: KeyboardEvent) {
  if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
  if (typingIn(e.target) || !shortcutEnabled()) return;
  for (let i = targets.length - 1; i >= 0; i--) {
    const input = targets[i]?.();
    // Skips a field that is not displayed, such as the phone-only one.
    if (input && (input.checkVisibility?.() ?? true)) {
      e.preventDefault();
      input.focus();
      input.select();
      return;
    }
  }
}

/** Lets a search field take the shortcut; returns the release. */
export function claimShortcut(target: Target): () => void {
  if (targets.length === 0) window.addEventListener("keydown", onKey);
  targets.push(target);
  return () => {
    const i = targets.lastIndexOf(target);
    if (i >= 0) targets.splice(i, 1);
    if (targets.length === 0) window.removeEventListener("keydown", onKey);
  };
}
