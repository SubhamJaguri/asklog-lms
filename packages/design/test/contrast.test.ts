import { describe, expect, it } from "vitest";
import { contrast, dark, light } from "../src/index.js";

// docs/design.md, "Contrast": checked against every surface each role sits on.
describe("approved palette accessibility (WCAG 2.2 AA)", () => {
  for (const [theme, c] of Object.entries({ light, dark })) {
    const surfaces = [c.bg, c.surface, c.surface2, c.amberSoft];

    it(`${theme}: text roles read at 4.5:1 on every surface`, () => {
      for (const surface of surfaces) {
        expect(contrast(c.text, surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(c.text2, surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(c.text3, surface)).toBeGreaterThanOrEqual(4.5);
      }
    });

    it(`${theme}: text on its own fill reads at 4.5:1`, () => {
      expect(contrast(c.amberInk, c.amberSoft)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.onAmber, c.amber)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.onTeal, c.teal)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.onTeal, c.tealHover)).toBeGreaterThanOrEqual(contrast(c.onTeal, c.teal));
      expect(contrast(c.onInk, c.ink)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.danger, c.dangerSoft)).toBeGreaterThanOrEqual(4.5);
    });

    it(`${theme}: ribbon shapes stand out at 3:1`, () => {
      expect(contrast(c.text, c.surface2)).toBeGreaterThanOrEqual(3);
      expect(contrast(c.text3, c.surface)).toBeGreaterThanOrEqual(3);
      expect(contrast(c.teal, c.surface)).toBeGreaterThanOrEqual(3);
    });
  }

  it("matches the worst cases the design table gives", () => {
    const worst = (fg: string, bgs: string[]) => Math.min(...bgs.map((b) => contrast(fg, b)));
    const on = (c: typeof light) => [c.bg, c.surface, c.surface2, c.amberSoft];
    expect(worst(light.text2, on(light))).toBeCloseTo(6.0, 1);
    expect(worst(dark.text2, on(dark))).toBeCloseTo(5.7, 1);
    expect(worst(light.text3, on(light))).toBeCloseTo(4.7, 1);
    expect(worst(dark.text3, on(dark))).toBeCloseTo(4.8, 1);
    expect(contrast(light.amberInk, light.amberSoft)).toBeCloseTo(5.3, 1);
    expect(contrast(dark.amberInk, dark.amberSoft)).toBeCloseTo(7.2, 1);
  });
});
