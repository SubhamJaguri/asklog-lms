import {
  LESSON_KINDS,
  LEVELS,
  PAGE_SIZE_DEFAULT,
  PAGE_SIZE_MAX,
  SEARCH_QUERY_MAX,
  UNAVAILABLE_REASONS,
  VIDEO_KINDS,
  type CourseOutput,
  type CoursesOutput,
  type SearchOutput,
  type TopicOutput,
  type TopicsOutput,
  type VideoOutput,
} from "@asklog-lms/contracts";
import { z } from "zod";
import { getCourse, getTopic, getVideo, listCourses, listTopics, search } from "../../catalog/read.js";
import type { AnyApiFunction, PublicApiFunction } from "../../core/types.js";

// The catalog's public reads (src/catalog/read.ts); wire types in
// @asklog-lms/contracts (catalog-api.ts). Anyone may call them.

export const group = "catalog";

const slug = z.string().min(1).max(100);
const page = {
  limit: z.number().int().min(1).max(PAGE_SIZE_MAX).default(PAGE_SIZE_DEFAULT),
  // Deep pages are for crawling, not reading; this keeps a request's cost bounded.
  offset: z.number().int().min(0).max(1000).default(0),
};

const pageOutput = z.object({ limit: z.number(), offset: z.number(), total: z.number() });
const ref = z.object({ slug: z.string(), name: z.string() });
const isoTime = z.iso.datetime();
const video = z.object({
  id: z.string(),
  externalId: z.string(),
  kind: z.enum(VIDEO_KINDS).nullable(),
  title: z.string(),
  publishedAt: isoTime.nullable(),
  durationSeconds: z.number().nullable(),
  thumbnailUrl: z.string().nullable(),
});
const section = z.object({
  id: z.string(),
  title: z.string(),
  summary: z.string().nullable(),
  level: z.enum(LEVELS).nullable(),
  startSeconds: z.number(),
  endSeconds: z.number().nullable(),
  isPick: z.boolean(),
  video,
  topics: z.array(ref),
});
const courseSummary = z.object({
  slug: z.string(),
  title: z.string(),
  goal: z.string(),
  level: z.enum(LEVELS).nullable(),
  coverUrl: z.string().nullable(),
  publishedAt: isoTime,
  lessonCount: z.number(),
  totalSeconds: z.number(),
  streamCount: z.number(),
});

const searchInput = z.object({
  query: z.string().trim().min(1).max(SEARCH_QUERY_MAX),
  level: z.enum(LEVELS).optional(),
  ...page,
});
const searchFn: PublicApiFunction<z.output<typeof searchInput>, SearchOutput> = {
  name: "search",
  auth: "none",
  inputSchema: searchInput,
  outputSchema: z.object({
    results: z.array(
      z.object({ section, match: z.array(z.object({ text: z.string(), matched: z.boolean() })) }),
    ),
    page: pageOutput,
  }),
  run: (input) => search(input),
};

const noInput = z.object({});
const topicsFn: PublicApiFunction<z.output<typeof noInput>, TopicsOutput> = {
  name: "topics",
  auth: "none",
  inputSchema: noInput,
  outputSchema: z.object({
    categories: z.array(ref.extend({ position: z.number() })),
    topics: z.array(
      ref.extend({ description: z.string().nullable(), category: ref.nullable(), sectionCount: z.number() }),
    ),
  }),
  run: () => listTopics(),
};

const topicInput = z.object({ slug, ...page });
const topicFn: PublicApiFunction<z.output<typeof topicInput>, TopicOutput> = {
  name: "topic",
  auth: "none",
  inputSchema: topicInput,
  outputSchema: z.object({
    topic: ref.extend({
      description: z.string().nullable(),
      aliases: z.array(z.string()),
      category: ref.nullable(),
      parent: ref.nullable(),
    }),
    stats: z.object({
      sections: z.number(),
      videos: z.number(),
      totalSeconds: z.number(),
      lastCoveredAt: isoTime.nullable(),
    }),
    prerequisites: z.array(ref),
    ladder: z.array(section),
    sections: z.array(section),
    sectionsPage: pageOutput,
    related: z.array(ref),
    courses: z.array(courseSummary),
  }),
  run: (input) => getTopic(input),
};

const coursesFn: PublicApiFunction<z.output<typeof noInput>, CoursesOutput> = {
  name: "courses",
  auth: "none",
  inputSchema: noInput,
  outputSchema: z.object({ courses: z.array(courseSummary) }),
  run: () => listCourses(),
};

const courseInput = z.object({ slug });
const courseFn: PublicApiFunction<z.output<typeof courseInput>, CourseOutput> = {
  name: "course",
  auth: "none",
  inputSchema: courseInput,
  outputSchema: z.object({
    course: courseSummary.extend({ description: z.string() }),
    modules: z.array(
      z.object({
        id: z.string(),
        position: z.number(),
        title: z.string(),
        lessons: z.array(
          z.object({
            id: z.string(),
            position: z.number(),
            kind: z.enum(LESSON_KINDS),
            title: z.string(),
            available: z.boolean(),
            unavailableReason: z.enum([...UNAVAILABLE_REASONS, "hidden"]).nullable(),
            startSeconds: z.number().nullable(),
            endSeconds: z.number().nullable(),
            sectionId: z.string().nullable(),
            video,
          }),
        ),
      }),
    ),
  }),
  run: (input) => getCourse(input),
};

const videoInput = z.object({ id: z.uuid() });
const videoFn: PublicApiFunction<z.output<typeof videoInput>, VideoOutput> = {
  name: "video",
  auth: "none",
  inputSchema: videoInput,
  outputSchema: z.object({
    video: video.extend({
      description: z.string(),
      chapters: z.array(z.object({ title: z.string(), startSeconds: z.number(), endSeconds: z.number() })),
    }),
    sections: z.array(section),
  }),
  run: (input) => getVideo(input),
};

export const functions: AnyApiFunction[] = [searchFn, topicsFn, topicFn, coursesFn, courseFn, videoFn];
