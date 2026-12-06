/**
 * The YouTube Data API v3 client (src/ingest/youtube/client.ts) against a
 * fake fetch: the key stays out of URLs, pages and batches are followed, and
 * server errors are retried while client errors are not.
 */
import { describe, expect, it } from "vitest";
import { YouTubeApiError, YouTubeClient } from "../src/ingest/youtube/client.js";
import { parseIsoDuration } from "../src/ingest/youtube/duration.js";

type Handler = (url: URL) => { status?: number; body: unknown } | Error;

/** A client whose HTTP calls go to `handler`; records every request. */
function fakeClient(handler: Handler) {
  const requests: { url: URL; headers: Headers }[] = [];
  const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    requests.push({ url, headers: new Headers(init?.headers) });
    const result = handler(url);
    if (result instanceof Error) throw result;
    return new Response(JSON.stringify(result.body), { status: result.status ?? 200 });
  }) as typeof fetch;
  const client = new YouTubeClient({ apiKey: "test-key", fetch: fetchFn, sleep: async () => {} });
  return { client, requests };
}

function videoResource(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    snippet: {
      channelId: "UCchannel",
      title: `Video ${id}`,
      description: "0:00 A\n1:00 B\n2:00 C",
      publishedAt: "2026-12-01T10:00:00Z",
      liveBroadcastContent: "none",
      thumbnails: {
        default: { url: "https://i.ytimg.com/vi/x/default.jpg" },
        high: { url: "https://i.ytimg.com/vi/x/hqdefault.jpg" },
      },
    },
    contentDetails: { duration: "PT1H2M3S" },
    status: { privacyStatus: "public", embeddable: true, uploadStatus: "processed" },
    ...overrides,
  };
}

describe("parseIsoDuration", () => {
  it("reads the API's durations", () => {
    expect(parseIsoDuration("PT1H2M3S")).toBe(3723);
    expect(parseIsoDuration("PT45S")).toBe(45);
    expect(parseIsoDuration("P1DT1M")).toBe(86460);
    expect(parseIsoDuration("P0D")).toBe(0);
    expect(parseIsoDuration("PT")).toBeNull();
    expect(parseIsoDuration("1:00")).toBeNull();
  });
});

describe("YouTubeClient", () => {
  it("sends the key in a header, never in the URL", async () => {
    const { client, requests } = fakeClient(() => ({
      body: {
        items: [
          {
            id: "UCchannel",
            snippet: { title: "Asklog", customUrl: "@asklogai" },
            contentDetails: { relatedPlaylists: { uploads: "UUchannel" } },
          },
        ],
      },
    }));

    const channel = await client.getChannel("@asklogai");

    expect(channel).toEqual({ id: "UCchannel", handle: "@asklogai", title: "Asklog", uploadsPlaylistId: "UUchannel" });
    const [request] = requests;
    expect(request?.url.searchParams.get("forHandle")).toBe("@asklogai");
    expect(request?.headers.get("x-goog-api-key")).toBe("test-key");
    expect(request?.url.toString()).not.toContain("test-key");
  });

  it("looks a channel up by id and reports a missing one", async () => {
    const { client, requests } = fakeClient(() => ({ body: { items: [] } }));
    await expect(client.getChannel("UCnope")).rejects.toMatchObject({ name: "YouTubeApiError", reason: "channelNotFound" });
    expect(requests[0]?.url.searchParams.get("id")).toBe("UCnope");
  });

  it("follows playlist pages to the end", async () => {
    const { client, requests } = fakeClient((url) =>
      url.searchParams.get("pageToken") === "p2"
        ? { body: { items: [{ contentDetails: { videoId: "c" } }] } }
        : { body: { items: [{ contentDetails: { videoId: "a" } }, { contentDetails: { videoId: "b" } }], nextPageToken: "p2" } },
    );

    expect(await client.listPlaylistVideoIds("UUchannel")).toEqual(["a", "b", "c"]);
    expect(requests).toHaveLength(2);
  });

  it("fetches videos 50 ids at a time and maps them", async () => {
    const ids = Array.from({ length: 51 }, (_, i) => `v${i}`);
    const { client, requests } = fakeClient((url) => ({
      body: { items: url.searchParams.get("id")!.split(",").map((id) => videoResource(id)) },
    }));

    const videos = await client.getVideos(ids);

    expect(videos).toHaveLength(51);
    expect(requests.map((r) => r.url.searchParams.get("id")!.split(",").length)).toEqual([50, 1]);
    expect(videos[0]).toEqual({
      id: "v0",
      channelId: "UCchannel",
      title: "Video v0",
      description: "0:00 A\n1:00 B\n2:00 C",
      publishedAt: new Date("2026-12-01T10:00:00Z"),
      durationSeconds: 3723,
      thumbnailUrl: "https://i.ytimg.com/vi/x/hqdefault.jpg",
      kind: "upload",
      privacyStatus: "public",
      embeddable: true,
      uploadStatus: "processed",
      liveBroadcastContent: "none",
    });
  });

  it("dates a live archive by when the stream started", async () => {
    const { client } = fakeClient(() => ({
      body: { items: [videoResource("live", { liveStreamingDetails: { actualStartTime: "2026-11-30T18:00:00Z" } })] },
    }));

    const [video] = await client.getVideos(["live"]);

    expect(video?.kind).toBe("live");
    expect(video?.publishedAt).toEqual(new Date("2026-11-30T18:00:00Z"));
  });

  it("retries server and network errors", async () => {
    let calls = 0;
    const { client } = fakeClient(() => {
      calls++;
      if (calls === 1) return new TypeError("fetch failed");
      if (calls === 2) return { status: 503, body: {} };
      return { body: { items: [] } };
    });

    expect(await client.getVideos(["a"])).toEqual([]);
    expect(calls).toBe(3);
  });

  it("does not retry client errors and names the reason", async () => {
    let calls = 0;
    const { client } = fakeClient(() => {
      calls++;
      return { status: 403, body: { error: { message: "quota exceeded", errors: [{ reason: "quotaExceeded" }] } } };
    });

    const error = await client.getVideos(["a"]).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(YouTubeApiError);
    expect(error).toMatchObject({ status: 403, reason: "quotaExceeded" });
    expect(calls).toBe(1);
  });
});
