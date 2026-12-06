/**
 * Which videos may be indexed and played (src/ingest/eligibility.ts):
 * public, embeddable and finished, from the channel being indexed, with a
 * reason for every other one.
 */
import { describe, expect, it } from "vitest";
import { availability } from "../src/ingest/eligibility.js";
import type { YouTubeVideo } from "../src/ingest/youtube/client.js";

const CHANNEL = "UCchannel";

const video: YouTubeVideo = {
  id: "abc",
  channelId: CHANNEL,
  title: "A stream",
  description: "",
  publishedAt: new Date("2026-12-01T00:00:00Z"),
  durationSeconds: 3600,
  thumbnailUrl: null,
  kind: "live",
  privacyStatus: "public",
  embeddable: true,
  uploadStatus: "processed",
  liveBroadcastContent: "none",
};

describe("availability", () => {
  it("accepts a public, embeddable, finished video from the channel, held for the streamer to confirm", () => {
    // Members-only is invisible to an API key, so no video is confirmed here.
    expect(availability(video, CHANNEL)).toEqual({ available: true, confirmed: false });
  });

  it.each<[string, YouTubeVideo | undefined, string]>([
    ["missing (private or deleted)", undefined, "removed"],
    ["private", { ...video, privacyStatus: "private" }, "removed"],
    ["unlisted", { ...video, privacyStatus: "unlisted" }, "unlisted"],
    ["from another channel", { ...video, channelId: "UCother" }, "other_channel"],
    ["a scheduled stream", { ...video, liveBroadcastContent: "upcoming" }, "not_ready"],
    ["still live", { ...video, liveBroadcastContent: "live" }, "not_ready"],
    ["still processing", { ...video, uploadStatus: "uploaded" }, "not_ready"],
    ["without a length", { ...video, durationSeconds: 0 }, "not_ready"],
    ["of an invalid length", { ...video, durationSeconds: Number.NaN }, "not_ready"],
    ["not embeddable", { ...video, embeddable: false }, "not_embeddable"],
  ])("rejects a video that is %s", (_name, input, reason) => {
    expect(availability(input, CHANNEL)).toEqual({ available: false, reason });
  });
});
