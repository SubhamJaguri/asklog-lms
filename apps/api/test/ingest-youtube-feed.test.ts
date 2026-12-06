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
