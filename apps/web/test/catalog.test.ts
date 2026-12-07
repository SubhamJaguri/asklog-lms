import { describe, expect, it } from "vitest";
import { ladderStages, toCategories, toTopic } from "@/lib/catalog";
import type { SectionSummary, TopicOutput } from "@asklog-lms/contracts";
import type { Section } from "@/lib/types";

const wireSection = (id: string, videoId: string, publishedAt: string): SectionSummary => ({
  id,
  title: id,
  summary: null,
  level: null,
  startSeconds: 0,
  endSeconds: 60,
  isPick: false,
  video: { id: videoId, externalId: videoId, kind: "live", title: videoId, publishedAt, durationSeconds: null, thumbnailUrl: null },
  topics: [],
});

describe("catalog answers for the pages", () => {
  it("groups topics under their categories, in the streamer's order", () => {
    const categories = toCategories({
      categories: [
        { slug: "hosting", name: "Hosting", position: 2 },
        { slug: "db", name: "Databases", position: 1 },
        { slug: "empty", name: "Empty", position: 3 },
      ],
      topics: [
        { slug: "k3s", name: "K3s", description: null, category: { slug: "hosting", name: "Hosting" }, sectionCount: 2 },
        { slug: "postgres", name: "Postgres", description: null, category: { slug: "db", name: "Databases" }, sectionCount: 9 },
        { slug: "loose", name: "Loose", description: null, category: null, sectionCount: 1 },
      ],
    });
    expect(categories.map((c) => [c.slug, c.topics.map((t) => t.slug)])).toEqual([
      ["db", ["postgres"]],
      ["hosting", ["k3s"]],
      // A public topic not filed under a category yet stays findable.
      ["uncategorized", ["loose"]],
    ]);
  });

  it("names the ladder's stages from its order", () => {
    const steps = (n: number) => ladderStages(Array.from({ length: n }, () => ({}) as Section)).map((s) => s.stage);
    expect(steps(1)).toEqual(["start"]);
    expect(steps(3)).toEqual(["start", "build", "deeper"]);
    expect(steps(7)).toEqual(["start", "build", "build", "build", "build", "deeper", "deeper"]);
  });

  it("counts a topic's streams from its sections, newest first", () => {
    const out: TopicOutput = {
      topic: { slug: "pg", name: "Postgres", description: null, aliases: [], category: null, parent: null },
      stats: { sections: 3, videos: 2, totalSeconds: 180, lastCoveredAt: null },
      prerequisites: [],
      ladder: [],
      sections: [wireSection("a", "old", "2026-10-01T00:00:00Z"), wireSection("b", "new", "2026-11-01T00:00:00Z"), wireSection("c", "old", "2026-10-01T00:00:00Z")],
      sectionsPage: { limit: 50, offset: 0, hasMore: false },
      related: [],
      courses: [],
    };
    const topic = toTopic(out);
    expect(topic.streams.map((s) => [s.id, s.sectionCount])).toEqual([
      ["new", 1],
      ["old", 2],
    ]);
    expect(topic.description).toBe("");
    expect(topic.category).toBeNull();
  });
});
