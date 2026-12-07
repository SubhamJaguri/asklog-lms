import { dark, light, radius, spacing, type Colors } from "@asklog-lms/design";

/** `surface2` is `--surface-2`, `amberSoft` is `--amber-soft`. */
export function cssName(key: string): string {
  return `--${key.replace(/[A-Z0-9]/g, (c) => `-${c.toLowerCase()}`)}`;
}

function declarations(colors: Colors): string {
  return Object.entries(colors)
    .map(([key, value]) => `${cssName(key)}:${value}`)
    .join(";");
}

/**
 * The palettes from @asklog-lms/design as CSS variables. The system picks
 * the theme unless data-theme="light|dark" pins one, on <html> or on any
 * subtree (the design-system page shows both side by side).
 */
export function themeCss(): string {
  const scale = [
    ...spacing.map((px) => `--s-${px / 4}:${px}px`),
    ...Object.entries(radius).map(([name, px]) => `--r-${name}:${px}px`),
  ].join(";");
  return [
    `:root{color-scheme:light;${scale};${declarations(light)}}`,
    `@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){color-scheme:dark;${declarations(dark)}}}`,
    `[data-theme="light"]{color-scheme:light;color:var(--text);${declarations(light)}}`,
    `[data-theme="dark"]{color-scheme:dark;color:var(--text);${declarations(dark)}}`,
  ].join("\n");
}
