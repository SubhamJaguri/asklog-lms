import { dark, light } from "@asklog-lms/design";
import { describe, expect, it } from "vitest";
import { cssName, themeCss } from "@/lib/themeCss";

describe("themeCss", () => {
  it("names tokens as the stylesheets use them", () => {
    expect(cssName("surface2")).toBe("--surface-2");
    expect(cssName("amberSoft")).toBe("--amber-soft");
    expect(cssName("text3")).toBe("--text-3");
    expect(cssName("onTeal")).toBe("--on-teal");
  });

  it("follows the system unless a theme is pinned", () => {
    const css = themeCss();
    expect(css).toContain(`:root{color-scheme:light;`);
    expect(css).toContain(`@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){color-scheme:dark;`);
    expect(css).toContain(`[data-theme="dark"]{color-scheme:dark;color:var(--text);`);
    expect(css).toContain(`--amber:${light.amber}`);
    expect(css).toContain(`--amber:${dark.amber}`);
    expect(css).toContain("--s-16:64px");
    expect(css).toContain("--r-lg:14px");
  });
});
