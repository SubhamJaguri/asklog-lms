// URLs inside the site. The site is a static export, so a page that shows
// one record takes its id in the query string.

import { youtubeUrl } from "@asklog-lms/design";
import type { SearchQuery } from "./types";

export function searchHref({ q, level, length, time, sort }: SearchQuery): string {
  const params = new URLSearchParams({ q });
  if (level) params.set("level", level);
  if (length && length !== "any") params.set("length", length);
  if (time && time !== "any") params.set("time", time);
  if (sort && sort !== "best") params.set("sort", sort);
  return `/search?${params}`;
}

export const topicHref = (slug: string) => `/topic?slug=${encodeURIComponent(slug)}`;

export const categoryHref = (slug: string) => `/topics#${encodeURIComponent(slug)}`;

export const courseHref = (slug: string) => `/course?slug=${encodeURIComponent(slug)}`;

/** The section player, from the section's start or from a moment inside it. */
export function sectionHref(id: string, at?: number): string {
  const t = at === undefined ? "" : `&t=${Math.floor(at)}`;
  return `/learn?section=${encodeURIComponent(id)}${t}`;
}

/**
 * Where "Play from" goes. The section player (sectionHref) ships with the
 * player's pull request; until it does, the moment on YouTube.
 */
export function playHref(section: { startSeconds: number; video: { externalId: string } }, at?: number): string {
  return youtubeUrl(section.video.externalId, at ?? section.startSeconds);
}

/**
 * Where a course lesson plays, from `seconds` into its video. The player
 * (lessonHref) ships with the player's pull request; until then, the moment
 * on YouTube.
 */
export function lessonPlayHref(_slug: string, _lessonId: string, youtubeId: string, seconds: number): string {
  return youtubeUrl(youtubeId, seconds);
}

/** A lesson in a course's player. */
export const lessonHref = (slug: string, lessonId: string) =>
  `/learn?course=${encodeURIComponent(slug)}&lesson=${encodeURIComponent(lessonId)}`;

/**
 * Where "Resume lesson" goes. The player (lessonHref) ships with the player's
 * pull request; until it does, the lesson's moment on YouTube.
 */
export function resumeHref(_slug: string, next: { id: string; videoId: string; startSeconds?: number }): string {
  return youtubeUrl(next.videoId, next.startSeconds);
}
