import type { YouTubeVideo } from "./youtube/client.js";

/**
 * Why a video cannot be shown or played:
 *
 * - `removed`: the API no longer returns it. An API key cannot tell a private
 *   video from a deleted one, so both land here.
 * - `unlisted`: it is reachable by link but not public.
 * - `not_embeddable`: the owner turned embedding off, so our player cannot play it.
 * - `not_ready`: a scheduled or still-running stream, or an upload still processing.
 * - `other_channel`: it is not from the channel being indexed.
 */
export type UnavailableReason = "removed" | "unlisted" | "not_embeddable" | "not_ready" | "other_channel";

export type Availability = { available: true } | { available: false; reason: UnavailableReason };

/**
 * Whether a video may be in the public index and play as a lesson
 * (vision.md: public and embeddable only, from the channel being indexed).
 * `video` is undefined when the API did not return it.
 *
 * Members-only videos are not detectable with an API key; they are listed in
 * the admin like any other video, and the streamer excludes them by hand.
 */
export function availability(video: YouTubeVideo | undefined, channelId: string): Availability {
  if (!video || video.privacyStatus === "private") return { available: false, reason: "removed" };
  if (video.channelId !== channelId) return { available: false, reason: "other_channel" };
  if (video.privacyStatus !== "public") return { available: false, reason: "unlisted" };
  if (video.liveBroadcastContent !== "none" || video.uploadStatus !== "processed") {
    return { available: false, reason: "not_ready" };
  }
  if (!video.embeddable) return { available: false, reason: "not_embeddable" };
  return { available: true };
}
