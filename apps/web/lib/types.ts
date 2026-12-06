/**
 * The learner-facing data model (vision.md, "Data model"), as the web app
 * reads it from the api. Times are in seconds, dates are ISO strings.
 */

export type Level = "beginner" | "intermediate" | "advanced";

export interface Video {
  id: string;
  youtubeId: string;
  title: string;
  /** A live stream archive, or an upload such as a course video. */
  kind: "live" | "upload";
  publishedAt: string;
  durationSeconds: number;
  views?: number;
}

export interface TopicRef {
  slug: string;
  name: string;
}

/** The core unit: a part of a video with a start and an end. */
export interface Section {
  id: string;
  video: Video;
  start: number;
  end: number;
  title: string;
  summary?: string;
  level: Level;
  topics: TopicRef[];
  /** The streamer's "best explanation" flag. */
  pick?: boolean;
}

/** The transcript line that matched a search, with the words to mark. */
export interface Quote {
  at: number;
  text: string;
  terms: string[];
}

export type WatchState = "now" | "watched" | "unwatched";

export type LessonState = "done" | "next" | "todo" | "unavailable";
