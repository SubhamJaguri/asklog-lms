import type { CourseDetail, CourseModule, Lesson, LessonProgress, LessonState, Section, Video } from "./types";

/** A lesson with its place in the course: `number` counts from 1 across modules. */
export interface NumberedLesson {
  lesson: Lesson;
  module: CourseModule;
  number: number;
}

export function lessonsOf(course: CourseDetail): NumberedLesson[] {
  let number = 0;
  return course.modules.flatMap((module) =>
    module.lessons.map((lesson) => ({ lesson, module, number: ++number })),
  );
}

/** The video a lesson plays. */
export function lessonVideo(lesson: Lesson): Video {
  return lesson.kind === "section" ? lesson.section.video : lesson.video;
}

/**
 * Where in its video a lesson starts and ends, in seconds. A course video
 * plays whole; `end` is null when the video's length is not known yet (a
 * last chapter, or a video the ingest has not measured).
 */
export function lessonRange(lesson: Lesson): { start: number; end: number | null } {
  if (lesson.kind === "video") return { start: 0, end: lesson.video.durationSeconds };
  const { section } = lesson;
  return { start: section.startSeconds, end: section.endSeconds ?? section.video.durationSeconds };
}

/** Seconds the lesson plays for, or null when its end is not known. */
export function lessonLength(lesson: Lesson): number | null {
  const { start, end } = lessonRange(lesson);
  return end === null ? null : end - start;
}

/**
 * The lesson to play next: the resume point if it is still open, otherwise the
 * first available lesson not done yet. Undefined when every lesson is done.
 */
export function upNext(course: CourseDetail, progress: LessonProgress): Lesson | undefined {
  const done = new Set(progress.done);
  const open = (lesson: Lesson) => !lesson.unavailable && !done.has(lesson.id);
  const all = lessonsOf(course).map((entry) => entry.lesson);
  const resume = all.find((lesson) => lesson.id === progress.resume?.lessonId);
  return resume && open(resume) ? resume : all.find(open);
}

export function lessonState(lesson: Lesson, progress: LessonProgress, next: Lesson | undefined): LessonState {
  if (lesson.unavailable) return "unavailable";
  if (progress.done.includes(lesson.id)) return "done";
  return lesson.id === next?.id ? "next" : "todo";
}

export interface CourseStats {
  lessons: number;
  /** Lessons that can be played; unavailable ones do not count towards progress. */
  available: number;
  done: number;
  /** Seconds of playable lessons whose length is known. */
  length: number;
  /** Seconds of playable lessons not done yet, whose length is known. */
  remaining: number;
  streams: number;
  courseVideos: number;
}

export function courseStats(course: CourseDetail, progress: LessonProgress): CourseStats {
  const done = new Set(progress.done);
  const all = lessonsOf(course).map((entry) => entry.lesson);
  const playable = all.filter((lesson) => !lesson.unavailable);
  const sum = (lessons: Lesson[]) => lessons.reduce((total, l) => total + (lessonLength(l) ?? 0), 0);
  return {
    lessons: all.length,
    available: playable.length,
    done: playable.filter((lesson) => done.has(lesson.id)).length,
    length: sum(playable),
    remaining: sum(playable.filter((lesson) => !done.has(lesson.id))),
    streams: new Set(playable.filter((l) => l.kind === "section").map((l) => lessonVideo(l).id)).size,
    courseVideos: playable.filter((lesson) => lesson.kind === "video").length,
  };
}

/** A stream the course draws from, with the spans its lessons cover. */
export interface SourceStream {
  video: Video;
  lessons: number;
  /** The lessons' ranges, sorted, with touching or overlapping ranges merged. */
  spans: { start: number; end: number }[];
}

export function sourceStreams(course: CourseDetail): SourceStream[] {
  const byVideo = new Map<string, Section[]>();
  for (const { lesson } of lessonsOf(course)) {
    if (lesson.kind !== "section" || lesson.unavailable) continue;
    const id = lesson.section.video.id;
    byVideo.set(id, [...(byVideo.get(id) ?? []), lesson.section]);
  }
  return [...byVideo.values()]
    .map((sections) => {
      const video = sections[0]!.video;
      const end = (s: Section) => s.endSeconds ?? video.durationSeconds ?? s.startSeconds;
      return {
        video,
        lessons: sections.length,
        spans: mergeSpans(sections.map((s) => ({ start: s.startSeconds, end: end(s) }))),
      };
    })
    .sort((a, b) => a.video.publishedAt.localeCompare(b.video.publishedAt));
}

function mergeSpans(ranges: { start: number; end: number }[]) {
  const spans: { start: number; end: number }[] = [];
  for (const { start, end } of [...ranges].sort((a, b) => a.start - b.start)) {
    const last = spans.at(-1);
    if (last && start <= last.end) last.end = Math.max(last.end, end);
    else spans.push({ start, end });
  }
  return spans;
}

/** The note beside a module heading: "done", "2 of 3" or "1 unavailable". */
export function moduleStatus(module: CourseModule, progress: LessonProgress): string | undefined {
  const unavailable = module.lessons.filter((lesson) => lesson.unavailable).length;
  const playable = module.lessons.filter((lesson) => !lesson.unavailable);
  const done = playable.filter((lesson) => progress.done.includes(lesson.id)).length;
  if (playable.length > 0 && done === playable.length) return "done";
  if (done > 0) return `${done} of ${playable.length}`;
  if (unavailable > 0) return `${unavailable} unavailable`;
  return undefined;
}

/** The part of a stream title after "|", which names the models: "GPT Astra + Opus 5.5". */
export function streamTag(title: string): string {
  const tag = title.split("|")[1] ?? title;
  return tag.replace(/🔴|LIVE/g, "").trim();
}
