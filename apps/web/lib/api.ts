/*
 * Data for the pages, from the api at NEXT_PUBLIC_API_URL (learn-api.asklog.ai
 * in production). Without it (local development, a UI-only deploy) the same
 * calls are answered from sample data (lib/sampleApi.ts), so pages never know
 * which one they read.
 */
import { sampleApi } from "./sampleApi";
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
  overview(): Promise<Overview>;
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

export const API_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "";

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** The api's answer: its output, or an error with a code to branch on. */
type Envelope<T> = { status: "ok"; output: T } | { status: "error"; errorMessage: string; errorCode?: string };

/**
 * Calls one api procedure: POST /<group>/<name> with a JSON body, answered in
 * the envelope above. Stands in for the shared client until packages/contracts
 * carries it.
 */
async function call<T>(procedure: string, input: object = {}, { auth = false } = {}): Promise<T> {
  const response = await fetch(`${API_URL}/${procedure}`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    credentials: auth ? "include" : "omit",
    body: JSON.stringify(input),
  });
  let envelope: Envelope<T>;
  try {
    envelope = (await response.json()) as Envelope<T>;
  } catch {
    throw new ApiError(`http_${response.status}`, `${procedure} answered ${response.status} without an envelope`);
  }
  if (envelope.status === "ok") return envelope.output;
  throw new ApiError(envelope.errorCode ?? `http_${response.status}`, envelope.errorMessage);
}

/** A record that may not exist: null for not_found, the error otherwise. */
async function maybe<T>(procedure: string, input: object): Promise<T | null> {
  try {
    return await call<T>(procedure, input);
  } catch (error) {
    if (error instanceof ApiError && error.code === "not_found") return null;
    throw error;
  }
}

/** The signed-in learner's data: signed out reads as empty, not as a failure. */
async function mine<T>(procedure: string, empty: T): Promise<T> {
  try {
    return await call<T>(procedure, {}, { auth: true });
  } catch (error) {
    if (error instanceof ApiError && (error.code === "unauthenticated" || error.code === "http_401")) return empty;
    throw error;
  }
}

const rpcApi: Api = {
  overview: () => call("catalog/stats"),
  categories: () => call("catalog/topics"),
  topic: (slug) => maybe("catalog/topic", { slug }),
  courses: () => call("catalog/courses"),
  streams: ({ limit }) => call("catalog/videos", { kind: "live", limit }),
  stream: (id) => maybe("catalog/video", { id }),
  search: (query) => call("catalog/search", query),
  viewer: () => mine<Viewer | null>("account/me", null),
  progress: () => mine<CourseProgress[]>("progress/courses", []),
  watched: () => mine<string[]>("progress/watched", []),
};

export const api: Api = API_URL ? rpcApi : sampleApi;
