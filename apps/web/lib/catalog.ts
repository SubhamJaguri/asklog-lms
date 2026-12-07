/*
 * The catalog functions' answers (@asklog-lms/contracts) turned into what the
 * pages draw (lib/types.ts). Anything the api does not send yet (a section
 * count per stream, the course's modules) is left out rather than invented.
 */
import type {
  CourseSummary as CatalogCourse,
  SearchOutput,
  SectionSummary,
  TopicOutput,
  TopicsOutput,
  VideoOutput,
  VideoSummary,
} from "@asklog-lms/contracts";
import { newestFirst, sectionLength } from "./sections";
import type {
  Category,
  CourseSummary,
  LadderStep,
  LengthFilter,
  SearchHit,
  SearchQuery,
  SearchResponse,
  Section,
  Stream,
  StreamDetail,
  TimeFilter,
  TopicDetail,
  Video,
} from "./types";

export function toVideo(v: VideoSummary): Video {
  return {
    id: v.id,
    externalId: v.externalId,
    title: v.title,
    kind: v.kind,
    publishedAt: v.publishedAt,
    durationSeconds: v.durationSeconds,
  };
}

export function toSection(s: SectionSummary): Section {
  return {
    id: s.id,
    video: toVideo(s.video),
    startSeconds: s.startSeconds,
    endSeconds: s.endSeconds,
    title: s.title,
    summary: s.summary,
    level: s.level,
    topics: s.topics,
    isPick: s.isPick,
  };
}

export function toCourse(c: CatalogCourse): CourseSummary {
  return {
    slug: c.slug,
    title: c.title,
    summary: c.goal,
    level: c.level,
    coverVideoId: null,
    coverUrl: c.coverUrl,
    lessonCount: c.lessonCount,
    durationSeconds: c.totalSeconds,
    streamCount: c.streamCount,
    videoCount: 0,
    modules: [],
  };
}

const LENGTHS: Record<LengthFilter, [number, number]> = {
  any: [0, Infinity],
  short: [0, 600],
  medium: [600, 1200],
  long: [1200, Infinity],
};
const DAYS: Record<TimeFilter, number> = { any: Infinity, month: 31, quarter: 92, year: 366 };

/**
 * One page of catalog/search as the page's hits. catalog/search ranks and
 * filters by level; length and date filter here, so a page can yield fewer
 * hits than it had rows (lib/api.ts reads on until it has enough).
 */
export function refineHits(query: SearchQuery, out: SearchOutput, now = Date.now()): SearchHit[] {
  const [min, max] = LENGTHS[query.length ?? "any"];
  const since = now - DAYS[query.time ?? "any"] * 86_400_000;
  return out.results
    .map((r) => ({ section: toSection(r.section), quote: { at: null, parts: r.match } }))
    .filter(({ section }) => {
      const length = sectionLength(section);
      const inLength = length === null ? min === 0 && max === Infinity : length >= min && length < max;
      const published = section.video.publishedAt ? Date.parse(section.video.publishedAt) : null;
      const inTime = since === -Infinity || (published !== null && published >= since);
      return inLength && inTime;
    });
}

/** The hits found so far as a response: ordered as asked, with their counts and where more start. */
export function searchResponse(query: SearchQuery, found: SearchHit[], nextOffset: number | null): SearchResponse {
  const hits = [...found];
  if (query.sort === "newest") hits.sort((a, b) => newestFirst(a.section.video.publishedAt, b.section.video.publishedAt));
  if (query.sort === "shortest") {
    hits.sort((a, b) => (sectionLength(a.section) ?? Infinity) - (sectionLength(b.section) ?? Infinity));
  }
  return {
    query: query.q,
    total: hits.length,
    streamCount: new Set(hits.map((h) => h.section.video.id)).size,
    totalSeconds: hits.reduce((n, h) => n + (sectionLength(h.section) ?? 0), 0),
    hits,
    related: [],
    suggestions: [],
    nextOffset,
  };
}

/** The group for public topics not filed under a category yet, last in the list. */
export const OTHER_CATEGORY = { slug: "uncategorized", name: "Other topics" } as const;

/** Categories in the streamer's order, each with its topics by name; uncategorized topics go under "Other topics". */
export function toCategories(out: TopicsOutput): Category[] {
  const known = new Set(out.categories.map((c) => c.slug));
  const ref = ({ slug, name }: { slug: string; name: string }) => ({ slug, name });
  const filed = [...out.categories]
    .sort((a, b) => a.position - b.position)
    .map((c) => ({
      slug: c.slug,
      name: c.name,
      topics: out.topics.filter((t) => t.category?.slug === c.slug).map(ref),
    }));
  const other = out.topics.filter((t) => !t.category || !known.has(t.category.slug)).map(ref);
  return [...filed, { ...OTHER_CATEGORY, topics: other }].filter((c) => c.topics.length > 0);
}

/**
 * The ladder comes as one ordered list; the page names its stages: the first
 * step starts here, the last third goes deeper, the rest build on it.
 */
export function ladderStages(sections: Section[]): LadderStep[] {
  const deeperFrom = Math.max(1, Math.ceil((sections.length * 2) / 3));
  return sections.map((section, i) => ({
    stage: i === 0 ? "start" : i >= deeperFrom ? "deeper" : "build",
    section,
  }));
}

/** The streams among a topic's sections, newest first, with how many of those sections each holds. */
function streamsOf(sections: Section[]): Stream[] {
  const byVideo = new Map<string, Stream>();
  for (const s of sections) {
    const known = byVideo.get(s.video.id);
    byVideo.set(s.video.id, { ...s.video, sectionCount: (known?.sectionCount ?? 0) + 1 });
  }
  return [...byVideo.values()].sort((a, b) => newestFirst(a.publishedAt, b.publishedAt));
}

export function toTopic(out: TopicOutput): TopicDetail {
  const sections = out.sections.map(toSection);
  return {
    slug: out.topic.slug,
    name: out.topic.name,
    description: out.topic.description ?? "",
    category: out.topic.category,
    sectionCount: out.stats.sections,
    totalSeconds: out.stats.totalSeconds,
    prerequisites: out.prerequisites,
    related: out.related,
    streamCount: out.stats.videos,
    lastCoveredAt: out.stats.lastCoveredAt,
    streams: streamsOf(sections),
    ladder: ladderStages(out.ladder.map(toSection)),
    sections,
    courses: out.courses.map(toCourse),
  };
}

export function toStream(out: VideoOutput): StreamDetail {
  return {
    ...toVideo(out.video),
    sectionCount: out.sections.length,
    // The description's first paragraph; the rest is links and chapters.
    summary: out.video.description.split(/\n\s*\n/)[0]?.trim() ?? "",
    sections: out.sections.map(toSection),
  };
}

/*
 * Asked of the catalog and not in the contract yet: `catalog/stats` ({} in)
 * and `catalog/videos` ({ kind?, limit, offset } in, newest first). They move
 * to @asklog-lms/contracts with the functions.
 */
export interface StatsOutput {
  streams: number;
  totalSeconds: number;
  sections: number;
}

export interface VideosOutput {
  videos: (VideoSummary & { sectionCount: number })[];
  page: { limit: number; offset: number; hasMore: boolean };
}
