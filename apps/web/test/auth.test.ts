import { describe, expect, it } from "vitest";
import { safeNext, signInHref } from "@/lib/auth";

describe("safeNext", () => {
  it("keeps a path on this site", () => {
    expect(safeNext("/courses/postgres?lesson=3")).toBe("/courses/postgres?lesson=3");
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
