/**
 * The signed-in learner's progress: which lessons are done and where to pick
 * up again. Progress is kept per section or whole video, so a section done in
 * one course counts as done in every course and stream that shows it.
 *
 * Every position is in seconds from the start of the lesson's video, never
 * from the start of the lesson: a section from 1:12:40 saved one minute in is
 * 4420, not 60. Clients convert at their edges, if at all.
 */
import { z } from "zod";

const id = z.uuid();

/** `progress/course`: a course's lessons done and where to resume, by the course's slug. */
export const progressCourseInput = z.object({ slug: z.string().min(1).max(200) });
export type ProgressCourseInput = z.infer<typeof progressCourseInput>;

export const courseProgressOutput = z.object({
  /** Ids of the course's lessons that are done. */
  done: z.array(id),
  /**
   * The lesson the learner was last in, and where in its video (seconds from
   * the video's start). Null when there is none, or it can no longer be played.
   */
  resume: z.object({ lessonId: id, positionSeconds: z.number().int().nonnegative() }).nullable(),
});
export type CourseProgressOutput = z.infer<typeof courseProgressOutput>;

/**
 * The order of a learner's progress writes, as their client counts it:
 * higher is newer. The api applies a write only when it is newer than the
 * one that set what is stored, so a request that lands late never undoes a
 * later one. A client counts it up from the time in microseconds.
 */
export const progressSeq = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

/** `progress/mark`: marks a lesson done, or not done. */
export const progressMarkInput = z.object({ lessonId: id, done: z.boolean(), seq: progressSeq });
export type ProgressMarkInput = z.infer<typeof progressMarkInput>;

/** What is stored after the write: `applied` is false when a newer write had already set it. */
export const progressMarkOutput = z.object({ done: z.boolean(), applied: z.boolean() });
export type ProgressMarkOutput = z.infer<typeof progressMarkOutput>;

/** `progress/position`: where the learner is in a lesson, in seconds from its video's start (not the lesson's). */
export const progressPositionInput = z.object({
  lessonId: id,
  positionSeconds: z.number().int().nonnegative().max(24 * 3600),
  seq: progressSeq,
});
export type ProgressPositionInput = z.infer<typeof progressPositionInput>;

/** The place stored after the write: `applied` is false when a newer write had already set it. */
export const progressPositionOutput = z.object({ positionSeconds: z.number().int().nonnegative(), applied: z.boolean() });
export type ProgressPositionOutput = z.infer<typeof progressPositionOutput>;

/** `progress/watched`: ids of every section the learner has watched to the end. */
export const progressWatchedInput = z.object({});
export const progressWatchedOutput = z.array(id);
