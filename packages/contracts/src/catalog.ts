/**
 * The values the catalog's fields may take: channels, videos, sections,
 * topics and courses (vision.md, "How the data works"). The api's database
 * schema checks against these lists, and the api and web share them.
 */

export const CHANNEL_SOURCES = ["youtube"] as const;
export type ChannelSource = (typeof CHANNEL_SOURCES)[number];

/** A live stream's archive, or a video uploaded as such (often made for a course). */
export const VIDEO_KINDS = ["live", "upload"] as const;
export type VideoKind = (typeof VIDEO_KINDS)[number];

/** YouTube's privacy status, as the ingest last saw it. */
export const PRIVACY_STATUSES = ["public", "unlisted", "private"] as const;
export type PrivacyStatus = (typeof PRIVACY_STATUSES)[number];

/**
 * Whether a video can play here: public, embeddable, finished and from the
 * channel. Viewers see a video only while it is available, its playback is
 * confirmed by hand (members-only videos look public from outside), and it
 * is not excluded.
 */
export const AVAILABILITIES = ["available", "unavailable"] as const;
export type Availability = (typeof AVAILABILITIES)[number];

/**
 * Why a video cannot play. `removed` covers private and deleted, which the
 * ingest cannot tell apart; `not_ready` is upcoming, live, still processing
 * or of unknown length; `other_channel` is a course video from a channel
 * that is not indexed.
 */
export const UNAVAILABLE_REASONS = ["removed", "unlisted", "not_embeddable", "not_ready", "other_channel"] as const;
export type UnavailableReason = (typeof UNAVAILABLE_REASONS)[number];

export const LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type Level = (typeof LEVELS)[number];

/** Where a section's cut points came from. */
export const SECTION_SOURCES = ["chapter", "agent", "manual"] as const;
export type SectionSource = (typeof SECTION_SOURCES)[number];

/** Sections, topics and topic tags are proposed (by an agent or the ingest) and reviewed by the streamer. */
export const REVIEW_STATUSES = ["proposed", "approved", "rejected"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const COURSE_STATUSES = ["draft", "published"] as const;
export type CourseStatus = (typeof COURSE_STATUSES)[number];

/** A lesson is a stream section, or a whole YouTube video. */
export const LESSON_KINDS = ["section", "video"] as const;
export type LessonKind = (typeof LESSON_KINDS)[number];

export const USER_ROLES = ["learner", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

/**
 * One chapter of a video, as listed in its YouTube description: what the
 * ingest's parser returns and `videos.chapters` stores. Chapters exist only
 * for a video of known length, so every end is known.
 */
export interface Chapter {
  title: string;
  startSeconds: number;
  /** The next chapter's start, or the video's end for the last one. */
  endSeconds: number;
}

/** Ingest runs: a sync lists new and changed videos, a reconcile re-checks every known one. */
export const INGEST_RUN_KINDS = ["sync", "reconcile"] as const;
export type IngestRunKind = (typeof INGEST_RUN_KINDS)[number];

export const INGEST_RUN_TRIGGERS = ["nightly", "manual"] as const;
export type IngestRunTrigger = (typeof INGEST_RUN_TRIGGERS)[number];

export const INGEST_RUN_STATUSES = ["running", "succeeded", "failed"] as const;
export type IngestRunStatus = (typeof INGEST_RUN_STATUSES)[number];
