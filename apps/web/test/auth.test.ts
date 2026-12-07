import { describe, expect, it } from "vitest";
import { safeNext, signInHref } from "@/lib/auth";

describe("safeNext", () => {
  it("keeps a path on this site", () => {
    expect(safeNext("/courses/postgres?lesson=3")).toBe("/courses/postgres?lesson=3");
  });

  it("returns the path as the browser would resolve it", () => {
    expect(safeNext("/courses/../search?q=pg#top")).toBe("/search?q=pg#top");
  });

  it("refuses what a browser would resolve to another site", () => {
    for (const next of ["/\t/evil.example", "/\n/evil.example", "/\\\\evil.example", "/%5C/evil.example/x"]) {
      const kept = safeNext(next);
      expect(new URL(kept, "https://learn.asklog.ai").origin).toBe("https://learn.asklog.ai");
    }
    expect(safeNext("/\t/evil.example")).toBe("/");
  });

  it("sends anything else home", () => {
    for (const next of [null, undefined, "", "courses", "https://evil.example", "//evil.example", "/\\evil.example"]) {
      expect(safeNext(next)).toBe("/");
    }
  });
});

describe("signInHref", () => {
  it("carries where to return and why", () => {
    expect(signInHref("/courses/postgres", "start-course")).toBe(
      "/sign-in?next=%2Fcourses%2Fpostgres&intent=start-course",
    );
  });

  it("never carries another site", () => {
    expect(signInHref("//evil.example")).toBe("/sign-in?next=%2F");
  });
});
