/*
 * Data for the pages, from the api at NEXT_PUBLIC_API_URL. Without it (local
 * development, previews) the same calls are answered from sample data
 * (lib/sampleApi.ts), so pages never know which one they read.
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
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function get<T>(path: string, init?: { optional?: boolean; auth?: boolean }): Promise<T | null> {
  const response = await fetch(`${API_URL}${path}`, {
    headers: { accept: "application/json" },
    credentials: init?.auth ? "include" : "omit",
  });
  if (init?.optional && (response.status === 404 || response.status === 401)) return null;
  if (!response.ok) throw new ApiError(response.status, `${path} answered ${response.status}`);
  return (await response.json()) as T;
}

async function must<T>(path: string): Promise<T> {
  return (await get<T>(path)) as T;
}

function query(q: SearchQuery): string {
  const params = new URLSearchParams({ q: q.q });
  for (const key of ["level", "length", "time", "sort"] as const) {
    const value = q[key];
    if (value) params.set(key, value);
  }
  return params.toString();
}

const httpApi: Api = {
  overview: () => must("/stats"),
  categories: () => must("/topics"),
  topic: (slug) => get(`/topics/${encodeURIComponent(slug)}`, { optional: true }),
  courses: () => must("/courses"),
  streams: ({ limit }) => must(`/videos?kind=live&limit=${limit}`),
  stream: (id) => get(`/videos/${encodeURIComponent(id)}`, { optional: true }),
  search: (q) => must(`/search?${query(q)}`),
  viewer: () => get("/me", { optional: true, auth: true }),
  progress: async () => (await get<CourseProgress[]>("/me/progress", { optional: true, auth: true })) ?? [],
  watched: async () => (await get<string[]>("/me/watched", { optional: true, auth: true })) ?? [],
};

export const api: Api = API_URL ? httpApi : sampleApi;
