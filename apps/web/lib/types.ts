/**
 * The learner-facing data model (vision.md, "Data model"), as the web app
 * reads it from the api. Field names follow the api's schema; these stand in
 * until packages/contracts carries the api's response types. Times are in
 * seconds, dates are ISO strings.
 */

export type Level = "beginner" | "intermediate" | "advanced";

export interface Video {
  id: string;
  /** The YouTube video id. */
  externalId: string;
  title: string;
  /** A live stream archive, or an upload such as a course video. */
  kind: "live" | "upload";
  publishedAt: string;
  /** Unknown until the ingest has the video's details. */
  durationSeconds: number | null;
  viewCount?: number;
}

export interface TopicRef {
  slug: string;
  name: string;
}

/** The core unit: a part of a video with a start and an end. */
export interface Section {
  id: string;
  video: Video;
  startSeconds: number;
  /** Null for the last chapter of a video: it runs to the video's end. */
  endSeconds: number | null;
  title: string;
  summary?: string;
  level: Level;
  topics: TopicRef[];
  /** The streamer's "best explanation" flag. */
  isPick?: boolean;
}

/** The transcript line that matched a search, with the words to mark. */
export interface Quote {
  at: number;
  text: string;
  terms: string[];
}

export type WatchState = "now" | "watched" | "unwatched";

export type LessonState = "done" | "next" | "todo" | "unavailable";

/** A topic with its category, for topic pages and the topic card in search. */
export interface TopicSummary extends TopicRef {
  description: string;
  category: TopicRef;
  sectionCount: number;
  totalSeconds: number;
}

/** A category and its topics, for "Browse by topic". */
export interface Category extends TopicRef {
  topics: TopicRef[];
}

export interface CourseSummary {
  slug: string;
  title: string;
  /** One line on what the course covers. */
  summary: string;
  level: Level;
  coverVideoId: string;
  lessonCount: number;
  durationSeconds: number | null;
  streamCount: number;
  videoCount: number;
  /** Lesson counts per module, in order. */
  modules: { title: string; lessonCount: number }[];
}

/** What the signed-in learner has done in a course. */
export interface CourseProgress {
  slug: string;
  /** Lessons done per module, in order. */
  doneByModule: number[];
  done: number;
  /** Lessons that count: unavailable ones do not. */
  total: number;
  next?: {
    id: string;
    number: number;
    title: string;
    module: string;
    kind: "section" | "video";
    videoId: string;
    publishedAt: string;
    startSeconds?: number;
    endSeconds?: number | null;
    durationSeconds: number | null;
  };
}

/** A stream and how many of its sections are approved. */
export interface Stream extends Video {
  sectionCount: number;
}

/** A stream with its sections, in order. */
export interface StreamDetail extends Stream {
  summary: string;
  sections: Section[];
}

export interface Overview {
  streams: number;
  totalSeconds: number;
  sections: number;
}

export interface SearchHit {
  section: Section;
  quote: Quote;
}

export type LengthFilter = "any" | "short" | "medium" | "long";
export type TimeFilter = "any" | "month" | "quarter" | "year";
export type SearchSort = "best" | "newest" | "shortest";

export interface SearchQuery {
  q: string;
  level?: Level;
  length?: LengthFilter;
  time?: TimeFilter;
  sort?: SearchSort;
}

export interface SearchResponse {
  query: string;
  total: number;
  streamCount: number;
  totalSeconds: number;
  hits: SearchHit[];
  /** The topic the query is about, when there is one. */
  topic?: TopicSummary;
  /** The course that covers that topic. */
  course?: CourseSummary;
  related: string[];
  /** Close searches when nothing matched. */
  suggestions: string[];
}

/** A section's place in a topic's "learn it in order" ladder. */
export interface LadderStep {
  stage: "start" | "build" | "deeper";
  section: Section;
}

export interface TopicDetail extends TopicSummary {
  prerequisites: TopicRef[];
  related: TopicRef[];
  streamCount: number;
  lastCoveredAt: string;
  streams: Stream[];
  ladder: LadderStep[];
  sections: Section[];
  courses: CourseSummary[];
}
