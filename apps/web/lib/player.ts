// What the player shows for a moment in a lesson: which transcript line, which
// chapter, where the lesson is in its course. Times are seconds in the video,
// not in the lesson.

import type { RibbonSegment } from "@/components/ui/Ribbon";
import { lessonRange, lessonsOf, playable, type NumberedLesson } from "./course";
import type { Chapter, CourseDetail, PlayableLesson, Section } from "./types";

/** The index of the item playing at `time`: the last one that has started. */
export function currentIndex(items: { startSeconds: number }[], time: number): number {
  let index = -1;
  items.forEach((item, i) => {
    if (item.startSeconds <= time) index = i;
  });
  return index;
}

/**
 * A video's chapters as ribbon segments. Each runs to the next chapter's
 * start; a chapter is watched once the learner has played past its end.
 */
export function chapterSegments(chapters: Chapter[], length: number, time: number, furthest: number): RibbonSegment[] {
  const sorted = [...chapters].sort((a, b) => a.startSeconds - b.startSeconds);
  const now = currentIndex(sorted, time);
  return sorted.map((chapter, i) => {
    const end = sorted[i + 1]?.startSeconds ?? length;
    return {
      id: String(chapter.startSeconds),
      start: chapter.startSeconds,
      end,
      title: chapter.title,
      state: i === now ? "now" : end <= furthest ? "watched" : "unwatched",
    };
  });
}

export interface LessonPlace {
  current: NumberedLesson;
  /** The next lesson in course order that can be played, done or not. */
  next?: NumberedLesson;
  total: number;
  moduleNumber: number;
}

export function lessonPlace(course: CourseDetail, lessonId: string): LessonPlace | undefined {
  const lessons = lessonsOf(course);
  const index = lessons.findIndex((entry) => entry.lesson.id === lessonId);
  const current = lessons[index];
  if (!current) return undefined;
  return {
    current,
    next: lessons.slice(index + 1).find((entry) => playable(entry.lesson)),
    total: lessons.length,
    moduleNumber: course.modules.indexOf(current.module) + 1,
  };
}

/**
 * Where playback starts: the saved place if it is still inside the lesson,
 * otherwise its start. Both are seconds from the start of the video.
 */
export function startTime(lesson: PlayableLesson, savedPosition?: number): number {
  const { start, end } = lessonRange(lesson);
  if (savedPosition === undefined || savedPosition < start) return start;
  // Within ten seconds of the end there is nothing left to resume.
  return end === null || savedPosition < end - 10 ? savedPosition : start;
}

/** The section after `section` in its stream, if there is one. */
export function nextInStream(streamSections: Section[], section: Section): Section | undefined {
  return [...streamSections]
    .sort((a, b) => a.startSeconds - b.startSeconds)
    .find((s) => s.startSeconds > section.startSeconds);
}
