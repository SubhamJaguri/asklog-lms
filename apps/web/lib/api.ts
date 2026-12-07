/*
 * Data for the pages, from the api at NEXT_PUBLIC_API_URL (learn-api.asklog.ai
 * by default). With NEXT_PUBLIC_SAMPLE_DATA=1 (local development, the UI-only
 * deploy) the same calls are answered from sample data (lib/sampleApi.ts), so
 * pages never know which one they read.
 */
import { createApiClient, type CallApi } from "@asklog-lms/contracts";
import { toCategories, toCourse, toSearch, toStream, toTopic, toVideo } from "./catalog";
import type {
  WireCoursesOutput,
  WireSearchOutput,
  WireStatsOutput,
  WireTopicOutput,
  WireTopicsOutput,
  WireVideoOutput,
  WireVideosOutput,
} from "./catalogWire";
import { sampleApi } from "./sampleApi";
import { API_URL as SITE_API_URL, SAMPLE_DATA } from "./site";
import type {
  Category,
  CourseProgress,
  CourseSummary,
  Overview,
  SearchQuery,
  SearchResponse,
  Stream,
  StreamDetail,
  TopicDetail,
} from "./types";

export interface Viewer {
  name: string;
}

export interface Api {
  /** The headline counts, or null when the api does not offer them yet. */
  overview(): Promise<Overview | null>;
  categories(): Promise<Category[]>;
  topic(slug: string): Promise<TopicDetail | null>;
  courses(): Promise<CourseSummary[]>;
  streams(options: { limit: number }): Promise<Stream[]>;
  stream(id: string): Promise<StreamDetail | null>;
  search(query: SearchQuery): Promise<SearchResponse>;
  /** The signed-in learner, or null when signed out. */
  viewer(): Promise<Viewer | null>;
  /** The signed-in learner's courses, most recent first. */
  progress(): Promise<CourseProgress[]>;
  /** Ids of the sections the signed-in learner has watched. */
  watched(): Promise<string[]>;
}

/** The most rows one catalog call returns (PAGE_SIZE_MAX in the catalog contract). */
const PAGE_SIZE_MAX = 50;

export const API_URL = SITE_API_URL.replace(/\/$/, "");

export class ApiError extends Error {
  constructor(
    /** The envelope's errorCode, or "unreachable" when no usable answer came. */
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

// Catalog calls need no account; the learner's own data travels with the
// sign-in cookie.
const publicCall = createApiClient({ baseUrl: API_URL, credentials: "omit" });
const signedInCall = createApiClient({ baseUrl: API_URL, credentials: "include" });

async function call<T>(fn: string, input: object = {}, client: CallApi = publicCall): Promise<T> {
  const result = await client<T>(fn, input);
  if (result.ok) return result.output;
  throw new ApiError(result.code ?? result.kind, result.message);
}

/** A record that may not exist: null for NOT_FOUND, the error otherwise. */
async function maybe<T>(fn: string, input: object): Promise<T | null> {
  try {
    return await call<T>(fn, input);
  } catch (error) {
    if (error instanceof ApiError && error.code === "NOT_FOUND") return null;
    throw error;
  }
}

/**
 * The signed-in learner's data. Signed out reads as empty, not as a failure,
 * and so does a function the api does not offer yet (UNKNOWN_FUNCTION), so
 * pages fall back to their signed-out view instead of an error.
 */
async function mine<T>(fn: string, empty: T): Promise<T> {
  try {
    return await call<T>(fn, {}, signedInCall);
  } catch (error) {
    if (error instanceof ApiError && (error.code === "UNAUTHENTICATED" || error.code === "UNKNOWN_FUNCTION")) {
      return empty;
    }
    throw error;
  }
}

/** A catalog read the api may not offer yet: absent (UNKNOWN_FUNCTION) reads as `empty`. */
async function optional<T>(fn: string, input: object, empty: T): Promise<T> {
  try {
    return await call<T>(fn, input);
  } catch (error) {
    if (error instanceof ApiError && error.code === "UNKNOWN_FUNCTION") return empty;
    throw error;
  }
}

const rpcApi: Api = {
  // Not in the catalog functions yet; until they are, home leaves out the
  // counts and the stream lists.
  overview: () => optional<WireStatsOutput | null>("catalog/stats", {}, null),
  streams: async ({ limit }) => {
    const out = await optional<WireVideosOutput | null>("catalog/videos", { kind: "live", limit }, null);
    return out ? out.videos.map((v) => ({ ...toVideo(v), sectionCount: v.sectionCount })) : [];
  },
  categories: async () => toCategories(await call<WireTopicsOutput>("catalog/topics")),
  topic: async (slug) => {
    const out = await maybe<WireTopicOutput>("catalog/topic", { slug, limit: PAGE_SIZE_MAX });
    return out && toTopic(out);
  },
  courses: async () => (await call<WireCoursesOutput>("catalog/courses")).courses.map(toCourse),
  stream: async (id) => {
    const out = await maybe<WireVideoOutput>("catalog/video", { id });
    return out && toStream(out);
  },
  search: async (query) =>
    toSearch(
      query,
      await call<WireSearchOutput>("catalog/search", {
        query: query.q,
        ...(query.level && { level: query.level }),
        limit: PAGE_SIZE_MAX,
      }),
    ),
  viewer: () => mine<Viewer | null>("account/me", null),
  // One course's progress is progress/course; the list across courses is not offered yet.
  progress: () => mine<CourseProgress[]>("progress/courses", []),
  watched: () => mine<string[]>("progress/watched", []),
};

export const api: Api = SAMPLE_DATA ? sampleApi : rpcApi;
