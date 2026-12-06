import type { YouTubeVideo } from "./youtube/client.js";

/**
 * Why a video cannot be shown or played:
 *
 * - `removed`: the API no longer returns it. An API key cannot tell a private
 *   video from a deleted one, so both land here.
 * - `unlisted`: it is reachable by link but not public.
 * - `not_embeddable`: the owner turned embedding off, so our player cannot play it.
 * - `not_ready`: a scheduled or still-running stream, an upload still
 *   processing, or anything without a known length to play.
 * - `other_channel`: it is not from the channel being indexed.
 */
export type UnavailableReason = "removed" | "unlisted" | "not_embeddable" | "not_ready" | "other_channel";

/**
 * What YouTube's public data says about a video. `available` is preliminary:
 * it is necessary for publication but never sufficient, because an API key
 * cannot see whether a video is members-only (vision.md excludes those).
 * `confirmed: false` is that hold made explicit: a video reaches the public
 * index or a course only once the streamer confirms its playback in the admin.
 */
export type Availability = { available: true; confirmed: false } | { available: false; reason: UnavailableReason };

/**
 * Whether a video may be in the public index and play as a lesson
 * (vision.md: public and embeddable only, from the channel being indexed),
 * pending the streamer's confirmation. `video` is undefined when the API did
 * not return it.
 */
export function availability(video: YouTubeVideo | undefined, channelId: string): Availability {
  if (!video || video.privacyStatus === "private") return { available: false, reason: "removed" };
  if (video.channelId !== channelId) return { available: false, reason: "other_channel" };
  if (video.privacyStatus !== "public") return { available: false, reason: "unlisted" };
  if (
    video.liveBroadcastContent !== "none" ||
    video.uploadStatus !== "processed" ||
    !Number.isFinite(video.durationSeconds) ||
    video.durationSeconds <= 0
  ) {
    return { available: false, reason: "not_ready" };
  }
  if (!video.embeddable) return { available: false, reason: "not_embeddable" };
  return { available: true, confirmed: false };
}
