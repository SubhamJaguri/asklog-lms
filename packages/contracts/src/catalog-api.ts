/**
 * Wire types for the catalog's public reads (`catalog/*`): search, topics,
 * courses and videos. Anyone may call them, signed in or not.
 *
 * Only what viewers may see is ever returned: approved sections, topics and
 * topic tags, published courses, and videos that are available, confirmed by
 * the streamer and not excluded. A course's lesson whose video or section is
 * not visible stays in the list, marked unavailable, so a course never shows
 * a dead link. Times are ISO 8601 strings; spans are whole seconds.
 */
import type { Chapter, Level, LessonKind, UnavailableReason, VideoKind } from "./catalog.js";

export const SEARCH_QUERY_MAX = 200;
export const PAGE_SIZE_DEFAULT = 20;
export const PAGE_SIZE_MAX = 50;

/** A page of a longer list: `offset` rows skipped, at most `limit` returned, `total` in all. */
export interface Page {
  limit: number;
  offset: number;
  total: number;
}

/** A video as cards and players show it. `externalId` is the YouTube id to embed. */
export interface VideoSummary {
  id: string;
  externalId: string;
  kind: VideoKind | null;
  title: string;
  publishedAt: string | null;
  durationSeconds: number | null;
  thumbnailUrl: string | null;
}

export interface TopicRef {
  slug: string;
  name: string;
}

export interface CategoryRef {
  slug: string;
  name: string;
}

/** A section: a span of a video. `endSeconds` null means it plays to the end of the video. */
export interface SectionSummary {
  id: string;
  title: string;
  summary: string | null;
  level: Level | null;
  startSeconds: number;
  endSeconds: number | null;
  /** The streamer's "best explanation" pick. */
  isPick: boolean;
  video: VideoSummary;
  topics: TopicRef[];
}

/**
 * Words around a search's match, split so a client highlights the matched
 * words without parsing markup: join the parts' text to get the passage.
 */
export interface MatchPart {
  text: string;
  matched: boolean;
}

// catalog/search --------------------------------------------------------------

export interface SearchInput {
  /** Words as a person types them: quoted phrases, `or`, and `-word` work as on web search engines. */
  query: string;
  level?: Level;
  limit?: number;
  offset?: number;
}

export interface SearchResult {
  section: SectionSummary;
  /** The passage that matched, from the transcript, else the summary, else the title. */
  match: MatchPart[];
}

export interface SearchOutput {
  results: SearchResult[];
  page: Page;
}

// catalog/topics --------------------------------------------------------------

export interface TopicSummary extends TopicRef {
  description: string | null;
  category: CategoryRef | null;
  /** Visible sections tagged with the topic. */
  sectionCount: number;
}

export interface TopicsOutput {
  /** In the streamer's order. */
  categories: (CategoryRef & { position: number })[];
  /** By name. */
  topics: TopicSummary[];
}

// catalog/topic ---------------------------------------------------------------

export interface TopicInput {
  slug: string;
  /** A page of the topic's `sections`. */
  limit?: number;
  offset?: number;
}

export interface CourseSummary {
  slug: string;
  title: string;
  goal: string;
  level: Level | null;
  coverUrl: string | null;
  publishedAt: string;
  /** Lessons in all, available or not. */
  lessonCount: number;
  /** Length of the available lessons. */
  totalSeconds: number;
  /** Distinct live streams the lessons are cut from. */
  streamCount: number;
}

export interface TopicOutput {
  topic: TopicRef & {
    description: string | null;
    aliases: string[];
    category: CategoryRef | null;
    parent: TopicRef | null;
  };
  stats: {
    sections: number;
    videos: number;
    totalSeconds: number;
    /** When the newest video with one of its sections was published. */
    lastCoveredAt: string | null;
  };
  prerequisites: TopicRef[];
  /** "Learn it in order": sections on the topic's ladder, first to last. */
  ladder: SectionSummary[];
  /** The topic's visible sections, newest video first: one page of them. */
  sections: SectionSummary[];
  sectionsPage: Page;
  /** Topics that share sections with this one, most shared first. */
  related: TopicRef[];
  /** Published courses with a lesson on the topic. */
  courses: CourseSummary[];
}

// catalog/courses -------------------------------------------------------------

export interface CoursesOutput {
  /** Newest first. */
  courses: CourseSummary[];
}

// catalog/course --------------------------------------------------------------

export interface CourseInput {
  slug: string;
}

/** Why a lesson cannot play: its video's reason, or `hidden` (excluded, unconfirmed, or a section not approved). */
export type LessonUnavailableReason = UnavailableReason | "hidden";

export interface Lesson {
  id: string;
  position: number;
  kind: LessonKind;
  /** The lesson's own title, else its section's or video's. */
  title: string;
  available: boolean;
  unavailableReason: LessonUnavailableReason | null;
  /** The span to play, for a section lesson; null for a whole video. */
  startSeconds: number | null;
  endSeconds: number | null;
  sectionId: string | null;
  video: VideoSummary;
}

export interface CourseModule {
  id: string;
  position: number;
  title: string;
  lessons: Lesson[];
}

export interface CourseOutput {
  course: CourseSummary & { description: string };
  modules: CourseModule[];
}

// catalog/video ---------------------------------------------------------------

export interface VideoInput {
  /** The video's id (not its YouTube id). */
  id: string;
}

export interface VideoOutput {
  video: VideoSummary & { description: string; chapters: Chapter[] };
  /** Its visible sections, in order. */
  sections: SectionSummary[];
}
