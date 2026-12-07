/*
 * The catalog functions' outputs as the api sends them: the shapes of
 * packages/contracts/src/catalog-api.ts in #27. When that lands, these
 * become imports from @asklog-lms/contracts and this file goes away.
 */
import type { Level } from "./types";

export interface WireTopicRef {
  slug: string;
  name: string;
}

export interface WireVideo {
  id: string;
  externalId: string;
  kind: "live" | "upload" | null;
  title: string;
  publishedAt: string | null;
  durationSeconds: number | null;
  thumbnailUrl: string | null;
}

export interface WireSection {
  id: string;
  title: string;
  summary: string | null;
  level: Level | null;
  startSeconds: number;
  endSeconds: number | null;
  isPick: boolean;
  video: WireVideo;
  topics: WireTopicRef[];
}

export interface WirePage {
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface WireCourse {
  slug: string;
  title: string;
  goal: string;
  level: Level | null;
  coverUrl: string | null;
  publishedAt: string;
  lessonCount: number;
  totalSeconds: number;
  streamCount: number;
}

export interface WireSearchOutput {
  results: { section: WireSection; match: { text: string; matched: boolean }[] }[];
  page: WirePage;
}

export interface WireTopicsOutput {
  categories: (WireTopicRef & { position: number })[];
  topics: (WireTopicRef & {
    description: string | null;
    category: WireTopicRef | null;
    sectionCount: number;
  })[];
}

export interface WireTopicOutput {
  topic: WireTopicRef & {
    description: string | null;
    aliases: string[];
    category: WireTopicRef | null;
    parent: WireTopicRef | null;
  };
  stats: { sections: number; videos: number; totalSeconds: number; lastCoveredAt: string | null };
  prerequisites: WireTopicRef[];
  ladder: WireSection[];
  sections: WireSection[];
  sectionsPage: WirePage;
  related: WireTopicRef[];
  courses: WireCourse[];
}

export interface WireCoursesOutput {
  courses: WireCourse[];
}

/**
 * Asked of the catalog, not in #27: `catalog/stats` ({} in) and
 * `catalog/videos` ({ kind?, limit, offset } in, newest first).
 */
export interface WireStatsOutput {
  streams: number;
  totalSeconds: number;
  sections: number;
}

export interface WireVideosOutput {
  videos: (WireVideo & { sectionCount: number })[];
  page: WirePage;
}

export interface WireVideoOutput {
  video: WireVideo & {
    description: string;
    chapters: { title: string; startSeconds: number; endSeconds: number }[];
  };
  sections: WireSection[];
}
