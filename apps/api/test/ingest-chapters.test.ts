/**
 * Chapters from a video description (src/ingest/chapters.ts), by the rules
 * YouTube applies itself, so a video's sections match the chapters viewers
 * see on YouTube.
 */
import { describe, expect, it } from "vitest";
import { parseChapters, parseTimestamp } from "../src/ingest/chapters.js";

describe("parseTimestamp", () => {
  it("reads m:ss, mm:ss and h:mm:ss", () => {
    expect(parseTimestamp("0:00")).toBe(0);
    expect(parseTimestamp("05:30")).toBe(330);
    expect(parseTimestamp("1:02:03")).toBe(3723);
  });

  it("rejects out-of-range parts", () => {
    expect(parseTimestamp("1:60")).toBeNull();
    expect(parseTimestamp("1:61:00")).toBeNull();
    expect(parseTimestamp("12")).toBeNull();
  });

  it("rejects anything that is not a whole timestamp", () => {
    for (const text of ["0:000", "1:2", ":30", "-1:00", "1::00", "0:00 ", "123:00:00", "a:00"]) {
      expect(parseTimestamp(text), text).toBeNull();
    }
  });
});

describe("parseChapters", () => {
  it("reads a chapter list in the middle of a description", () => {
    const description = [
      "Serverless functions open a new Postgres connection per request.",
      "",
      "Chapters:",
      "0:00 Intro",
      "1:15 - Why serverless runs out of connections",
      "4:02 – Adding a pooler",
      "",
      "9:40 | Measuring the fix",
      "",
      "Links:",
      "Docs mentioned at 5:00 https://example.com",
    ].join("\n");

    expect(parseChapters(description, 720)).toEqual([
      { title: "Intro", startSeconds: 0, endSeconds: 75 },
      { title: "Why serverless runs out of connections", startSeconds: 75, endSeconds: 242 },
      { title: "Adding a pooler", startSeconds: 242, endSeconds: 580 },
      { title: "Measuring the fix", startSeconds: 580, endSeconds: 720 },
    ]);
  });

  it("accepts brackets, list markers and hours", () => {
    const description = "[00:00] Start\n- (0:45:10) Middle\n• 1:30:00: End";
    expect(parseChapters(description, 6000)).toEqual([
      { title: "Start", startSeconds: 0, endSeconds: 2710 },
      { title: "Middle", startSeconds: 2710, endSeconds: 5400 },
      { title: "End", startSeconds: 5400, endSeconds: 6000 },
    ]);
  });

  it("leaves the last chapter open when the video's length is unknown", () => {
    expect(parseChapters("0:00 A\n1:00 B\n2:00 C", null)).toEqual([
      { title: "A", startSeconds: 0, endSeconds: 60 },
      { title: "B", startSeconds: 60, endSeconds: 120 },
      { title: "C", startSeconds: 120, endSeconds: null },
    ]);
    // The other chapters still need 10 seconds each.
    expect(parseChapters("0:00 A\n0:05 B\n2:00 C", null)).toEqual([]);
  });

  it("ignores timestamps before the list that starts at 0:00", () => {
    const description = "Live at 7:30 every day\n0:00 A\n1:00 B\n2:00 C";
    expect(parseChapters(description, 300).map((c) => c.title)).toEqual(["A", "B", "C"]);
  });

  it("returns nothing for a length that is given but not a positive number", () => {
    const description = "0:00 Intro\n1:00 Setup\n2:00 Deploy";
    for (const length of [Number.NaN, Number.POSITIVE_INFINITY, 0, -1]) {
      expect(parseChapters(description, length)).toEqual([]);
    }
    expect(parseChapters(description, 300)).toHaveLength(3);
  });

  it("returns nothing unless the list follows YouTube's rules", () => {
    // No 0:00 start.
    expect(parseChapters("0:10 A\n1:00 B\n2:00 C", 300)).toEqual([]);
    // Fewer than three.
    expect(parseChapters("0:00 A\n1:00 B", 300)).toEqual([]);
    // Out of order.
    expect(parseChapters("0:00 A\n2:00 B\n1:00 C", 300)).toEqual([]);
    // A chapter shorter than 10 seconds, including the last one.
    expect(parseChapters("0:00 A\n0:05 B\n2:00 C", 300)).toEqual([]);
    expect(parseChapters("0:00 A\n1:00 B\n4:55 C", 300)).toEqual([]);
    // A timestamp running on into more digits.
    expect(parseChapters("0:000 Intro\n1:000 Middle\n2:000 End", 300)).toEqual([]);
    expect(parseChapters("0:00:5 A\n1:00 B\n2:00 C", 300)).toEqual([]);
    // A timestamp with no title.
    expect(parseChapters("0:00\n1:00\n2:00", 300)).toEqual([]);
  });

  it("returns nothing for a description without timestamps", () => {
    expect(parseChapters("Vibe coding live daily", 3600)).toEqual([]);
    expect(parseChapters("", 3600)).toEqual([]);
  });
});
