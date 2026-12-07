/**
 * The key-free view of a channel (src/ingest/youtube/feed.ts): its RSS feed,
 * and oEmbed's answer on whether a video can be embedded.
 */
import { describe, expect, it } from "vitest";
import { YouTubeFeed, parseFeed } from "../src/ingest/youtube/feed.js";

// Trimmed from the channel's real feed.
const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
 <title>Asklog</title>
 <entry>
  <id>yt:video:mdafmzOEzWU</id>
  <yt:videoId>mdafmzOEzWU</yt:videoId>
  <yt:channelId>UCuSGmiNKS2yBPbCWfh3SG3w</yt:channelId>
  <title>Vibe coding an app like a senior engineer | Opus 5.5 🔴 LIVE</title>
  <published>2026-12-06T19:15:24+00:00</published>
  <media:group>
   <media:title>Vibe coding an app like a senior engineer | Opus 5.5 🔴 LIVE</media:title>
   <media:thumbnail url="https://i2.ytimg.com/vi/mdafmzOEzWU/hqdefault.jpg" width="480" height="360"/>
   <media:description>Live Coding &amp; Real-World Software Development
0:00 Intro</media:description>
  </media:group>
 </entry>
 <entry>
  <yt:videoId>1234567e890</yt:videoId>
  <yt:channelId>UCuSGmiNKS2yBPbCWfh3SG3w</yt:channelId>
  <title>Short</title>
  <published>2026-12-01T00:00:00+00:00</published>
 </entry>
</feed>`;

describe("parseFeed", () => {
  it("reads the channel title and every entry", () => {
    const feed = parseFeed(FEED);

    expect(feed.title).toBe("Asklog");
    expect(feed.videos).toEqual([
      {
        id: "mdafmzOEzWU",
        channelId: "UCuSGmiNKS2yBPbCWfh3SG3w",
        title: "Vibe coding an app like a senior engineer | Opus 5.5 🔴 LIVE",
        description: "Live Coding & Real-World Software Development\n0:00 Intro",
        publishedAt: new Date("2026-12-06T19:15:24Z"),
        thumbnailUrl: "https://i2.ytimg.com/vi/mdafmzOEzWU/hqdefault.jpg",
      },
      {
        // An id that looks like a number stays a string.
        id: "1234567e890",
        channelId: "UCuSGmiNKS2yBPbCWfh3SG3w",
        title: "Short",
        description: "",
        publishedAt: new Date("2026-12-01T00:00:00Z"),
        thumbnailUrl: null,
      },
    ]);
  });

  it("reads a feed with no videos", () => {
    expect(parseFeed("<feed><title>Empty</title></feed>")).toEqual({ title: "Empty", videos: [] });
  });

  it("refuses anything that is not a complete channel feed", () => {
    expect(() => parseFeed("<!doctype html><html><body>Before you continue to YouTube</body></html>")).toThrow("not a channel feed");
    expect(() => parseFeed("")).toThrow("not a channel feed");
    expect(() => parseFeed("<feed><title>A</title><entry><title>No id</title></entry></feed>")).toThrow(
      "entry 1 is incomplete: yt:videoId, yt:channelId, published",
    );
    expect(() =>
      parseFeed("<feed><title>A</title><entry><yt:videoId>a</yt:videoId><yt:channelId>UC</yt:channelId><title>T</title><published>soon</published></entry></feed>"),
    ).toThrow("entry 1 is incomplete: published");
  });
});

describe("YouTubeFeed.getChannel", () => {
  const answering = (status: number, body: string, contentType = "text/xml") =>
    new YouTubeFeed({ fetch: (async () => new Response(body, { status, headers: { "content-type": contentType } })) as typeof fetch });

  it("reads the channel's feed", async () => {
    const feed = await answering(200, FEED).getChannel("UCuSGmiNKS2yBPbCWfh3SG3w");
    expect(feed.videos.map((v) => v.id)).toEqual(["mdafmzOEzWU", "1234567e890"]);
  });

  it("fails on a page that is not the feed, rather than report an empty channel", async () => {
    await expect(answering(200, "<html><body>consent</body></html>", "text/html").getChannel("UCuSGmiNKS2yBPbCWfh3SG3w")).rejects.toThrow(
      "not a channel feed",
    );
    await expect(answering(500, "").getChannel("UCuSGmiNKS2yBPbCWfh3SG3w")).rejects.toThrow("500");
  });

  it("fails on a feed that lists another channel's videos", async () => {
    await expect(answering(200, FEED).getChannel("UCsomeoneelse")).rejects.toThrow("lists mdafmzOEzWU from UCuSGmiNKS2yBPbCWfh3SG3w");
  });

  it("gives up on a request that outlasts its deadline, body included", async () => {
    const slow = (async (_url: string, init: RequestInit) => {
      const body = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode("<feed>"));
          init.signal!.addEventListener("abort", () => controller.error(init.signal!.reason));
        },
      });
      return new Response(body, { status: 200 });
    }) as unknown as typeof fetch;

    await expect(new YouTubeFeed({ fetch: slow, timeoutMs: 20 }).getChannel("UCuSGmiNKS2yBPbCWfh3SG3w")).rejects.toThrow(/timeout|aborted/i);
  });
});

describe("YouTubeFeed.embedStatus", () => {
  const feedAnswering = (status: number) =>
    new YouTubeFeed({ fetch: (async () => new Response("{}", { status })) as typeof fetch });

  it("maps oEmbed's status codes", async () => {
    expect(await feedAnswering(200).embedStatus("a")).toBe("embeddable");
    expect(await feedAnswering(401).embedStatus("a")).toBe("not_embeddable");
    expect(await feedAnswering(403).embedStatus("a")).toBe("removed");
    expect(await feedAnswering(404).embedStatus("a")).toBe("removed");
    expect(await feedAnswering(400).embedStatus("a")).toBe("removed");
  });

  it("fails on anything else rather than guess", async () => {
    await expect(feedAnswering(500).embedStatus("a")).rejects.toThrow(/oEmbed for a: 500/);
  });
});
