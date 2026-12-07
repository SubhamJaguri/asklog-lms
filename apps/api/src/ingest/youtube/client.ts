import { parseIsoDuration } from "./duration.js";

const API_BASE = "https://www.googleapis.com/youtube/v3";
// The most ids or results the API returns per call.
const PAGE_SIZE = 50;
const RETRIES = 3;
/** How long one request may take, reading its body included. */
const REQUEST_TIMEOUT_MS = 15_000;

export type PrivacyStatus = "public" | "unlisted" | "private";

export interface YouTubeChannel {
  id: string;
  /** "@asklogai", when the channel has a handle. */
  handle: string | null;
  title: string;
  /** The playlist of every public upload and live archive. */
  uploadsPlaylistId: string;
}

/** A video as the YouTube Data API v3 reports it, reduced to what we keep. */
export interface YouTubeVideo {
  id: string;
  channelId: string;
  title: string;
  description: string;
  /** When the stream started, for a live archive; otherwise when it was published. */
  publishedAt: Date;
  durationSeconds: number;
  thumbnailUrl: string | null;
  kind: "live" | "upload";
  privacyStatus: PrivacyStatus;
  embeddable: boolean;
  /** "processed" once the video can be watched; also "uploaded", "failed", ... */
  uploadStatus: string;
  /** "none" for a finished video; "live" or "upcoming" for a stream not over yet. */
  liveBroadcastContent: string;
}

export class YouTubeApiError extends Error {
  constructor(
    readonly status: number,
    readonly reason: string,
    message: string,
  ) {
    super(message);
    this.name = "YouTubeApiError";
  }
}

export interface YouTubeClientOptions {
  apiKey: string;
  fetch?: typeof fetch;
  /** Waits between retries; replaced in tests. */
  sleep?: (ms: number) => Promise<void>;
  /** How long one request may take, reading its body included. */
  timeoutMs?: number;
}

/**
 * A read-only YouTube Data API v3 client authenticated by an API key, which
 * sees public data only. The key travels in a header, never in the URL, so it
 * cannot leak through logged URLs or error messages.
 *
 * Quota: every call here costs 1 unit (of 10,000 a day by default), and a call
 * covers up to 50 videos.
 */
export class YouTubeClient {
  readonly #apiKey: string;
  readonly #fetch: typeof fetch;
  readonly #sleep: (ms: number) => Promise<void>;
  readonly #timeoutMs: number;

  constructor(options: YouTubeClientOptions) {
    if (!options.apiKey) throw new Error("YouTube API key is empty");
    this.#apiKey = options.apiKey;
    this.#fetch = options.fetch ?? fetch;
    this.#sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.#timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
  }

  /** Looks a channel up by its handle ("@asklogai") or its id ("UC..."). */
  async getChannel(handleOrId: string, signal?: AbortSignal): Promise<YouTubeChannel> {
    const params: Record<string, string> = { part: "snippet,contentDetails" };
    if (handleOrId.startsWith("@")) params.forHandle = handleOrId;
    else params.id = handleOrId;

    const body = (await this.#get("channels", params, signal)) as ChannelListResponse;
    const channel = body.items?.[0];
    if (!channel) throw new YouTubeApiError(404, "channelNotFound", `No YouTube channel ${handleOrId}`);
    return {
      id: channel.id,
      handle: channel.snippet.customUrl ?? null,
      title: channel.snippet.title,
      uploadsPlaylistId: channel.contentDetails.relatedPlaylists.uploads,
    };
  }

  /** Every video id in a playlist, newest first for an uploads playlist. */
  async listPlaylistVideoIds(playlistId: string, signal?: AbortSignal): Promise<string[]> {
    const ids: string[] = [];
    let pageToken: string | undefined;
    do {
      const params: Record<string, string> = {
        part: "contentDetails",
        playlistId,
        maxResults: String(PAGE_SIZE),
      };
      if (pageToken) params.pageToken = pageToken;
      const body = (await this.#get("playlistItems", params, signal)) as PlaylistItemListResponse;
      for (const item of body.items ?? []) ids.push(item.contentDetails.videoId);
      pageToken = body.nextPageToken;
    } while (pageToken);
    return ids;
  }

  /**
   * The videos with these ids that an API key can see: public and unlisted
   * ones. A private or deleted video is simply absent from the result.
   */
  async getVideos(ids: readonly string[], signal?: AbortSignal): Promise<YouTubeVideo[]> {
    const videos: YouTubeVideo[] = [];
    for (let i = 0; i < ids.length; i += PAGE_SIZE) {
      const body = (await this.#get("videos", {
        part: "snippet,contentDetails,status,liveStreamingDetails",
        id: ids.slice(i, i + PAGE_SIZE).join(","),
        maxResults: String(PAGE_SIZE),
      }, signal)) as VideoListResponse;
      for (const item of body.items ?? []) videos.push(toVideo(item));
    }
    return videos;
  }

  async #get(resource: string, params: Record<string, string>, run?: AbortSignal): Promise<unknown> {
    const url = `${API_BASE}/${resource}?${new URLSearchParams(params)}`;
    for (let attempt = 0; ; attempt++) {
      const own = AbortSignal.timeout(this.#timeoutMs);
      const signal = run ? AbortSignal.any([own, run]) : own;
      let response: Response;
      try {
        response = await this.#fetch(url, {
          headers: { "X-Goog-Api-Key": this.#apiKey, Accept: "application/json" },
          signal,
        });
      } catch (error) {
        // A slow request is retried; a run out of time is not.
        if (attempt < RETRIES && !run?.aborted) {
          await this.#sleep(backoff(attempt));
          continue;
        }
        throw error;
      }
      if (response.ok) return response.json();

      // Server errors are retried; client errors (bad key, quota) are not.
      if (response.status >= 500 && attempt < RETRIES) {
        await this.#sleep(backoff(attempt));
        continue;
      }
      const body = (await response.json().catch(() => null)) as ErrorResponse | null;
      const reason = body?.error?.errors?.[0]?.reason ?? "unknown";
      const message = body?.error?.message ?? response.statusText;
      throw new YouTubeApiError(
        response.status,
        reason,
        `YouTube API ${resource}: ${response.status} ${reason}: ${message}`,
      );
    }
  }
}

function backoff(attempt: number): number {
  return 1000 * 2 ** attempt;
}

function toVideo(item: VideoResource): YouTubeVideo {
  const thumbnails = item.snippet.thumbnails ?? {};
  const thumbnail =
    thumbnails.maxres ?? thumbnails.standard ?? thumbnails.high ?? thumbnails.medium ?? thumbnails.default;
  const live = item.liveStreamingDetails;
  return {
    id: item.id,
    channelId: item.snippet.channelId,
    title: item.snippet.title,
    description: item.snippet.description ?? "",
    publishedAt: new Date(live?.actualStartTime ?? item.snippet.publishedAt),
    // Missing for a stream that has not ended yet ("P0D" while live).
    durationSeconds: parseIsoDuration(item.contentDetails?.duration ?? "") ?? 0,
    thumbnailUrl: thumbnail?.url ?? null,
    kind: live ? "live" : "upload",
    privacyStatus: item.status.privacyStatus,
    embeddable: item.status.embeddable ?? false,
    uploadStatus: item.status.uploadStatus,
    liveBroadcastContent: item.snippet.liveBroadcastContent ?? "none",
  };
}

// The parts of the API's responses that are read above.

interface ChannelListResponse {
  items?: {
    id: string;
    snippet: { title: string; customUrl?: string };
    contentDetails: { relatedPlaylists: { uploads: string } };
  }[];
}

interface PlaylistItemListResponse {
  items?: { contentDetails: { videoId: string } }[];
  nextPageToken?: string;
}

interface Thumbnail {
  url: string;
}

interface VideoResource {
  id: string;
  snippet: {
    channelId: string;
    title: string;
    description?: string;
    publishedAt: string;
    liveBroadcastContent?: string;
    thumbnails?: Partial<Record<"default" | "medium" | "high" | "standard" | "maxres", Thumbnail>>;
  };
  contentDetails?: { duration?: string };
  status: { privacyStatus: PrivacyStatus; embeddable?: boolean; uploadStatus: string };
  liveStreamingDetails?: { actualStartTime?: string };
}

interface VideoListResponse {
  items?: VideoResource[];
}

interface ErrorResponse {
  error?: { message?: string; errors?: { reason?: string }[] };
}
