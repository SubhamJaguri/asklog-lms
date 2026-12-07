import type { Chapter } from "@asklog-lms/contracts";

// The shape `videos.chapters` stores, shared with the api's readers and the web.
export type { Chapter };

/**
 * A chapter as parsed. Its end is null only for the last chapter of a video
 * whose length is unknown (the RSS feed gives none): it plays to the end.
 */
export interface ParsedChapter extends Omit<Chapter, "endSeconds"> {
  endSeconds: number | null;
}

// A timestamp: "0:00", "05:30" or "1:02:03" (hours and minutes two digits at
// most, seconds exactly two).
const TIMESTAMP = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/;

// A chapter line: a timestamp at the start, optionally in brackets or
// parentheses and after a list marker, followed by the title (with an
// optional separator such as "-", "–", "—", ":" or "|"). The timestamp must
// not run on into a digit or ":digit", so "0:000 Intro" is not read as 0:00.
const CHAPTER_LINE =
  /^\s*(?:[-*•▶►]\s*)?[[(]?((?:\d{1,2}:)?\d{1,2}:\d{2})(?!\d|:\d)[\])]?\s*(?:[-–—:|]\s*)?(\S.*?)\s*$/u;

// YouTube's own rules for when a description's timestamps become chapters:
// the first is at 0:00, there are at least three, and each lasts 10 seconds
// or more.
const MIN_CHAPTERS = 3;
const MIN_CHAPTER_SECONDS = 10;

/** "1:02:03" -> 3723. Returns null for anything that is not a whole timestamp. */
export function parseTimestamp(text: string): number | null {
  const match = TIMESTAMP.exec(text);
  if (!match) return null;
  const [h, m, s] = match.slice(1).map((part) => Number(part ?? 0));
  if (h === undefined || m === undefined || s === undefined) return null;
  if (s > 59 || (match[1] !== undefined && m > 59)) return null;
  return h * 3600 + m * 60 + s;
}

/**
 * The chapters in a video description, by the rules YouTube applies itself,
 * so the result matches the chapters viewers see on YouTube. Returns an empty
 * list when the description has no valid chapter list, or the video's length
 * is given but not a positive number.
 *
 * Only the first run of timestamped lines that starts at 0:00 is read, so a
 * later list (say, "links mentioned at 12:30") does not join it.
 *
 * `durationSeconds` is null when the length is unknown (the RSS feed has
 * none): the last chapter then has no end (see `ParsedChapter`), and its
 * 10-second minimum cannot be checked.
 */
export function parseChapters(description: string, durationSeconds: number | null): ParsedChapter[] {
  if (durationSeconds !== null && (!Number.isFinite(durationSeconds) || durationSeconds <= 0)) return [];
  const starts: { title: string; startSeconds: number }[] = [];
  let started = false;

  for (const line of description.split(/\r?\n/)) {
    const match = CHAPTER_LINE.exec(line);
    const seconds = match?.[1] === undefined ? null : parseTimestamp(match[1]);
    const title = match?.[2]?.trim();

    if (seconds === null || !title) {
      // A blank line may sit inside the list; any other text ends it.
      if (started && line.trim() !== "") break;
      continue;
    }
    if (!started) {
      if (seconds !== 0) continue;
      started = true;
    }
    const previous = starts.at(-1);
    if (previous && seconds <= previous.startSeconds) return [];
    starts.push({ title, startSeconds: seconds });
  }

  if (starts.length < MIN_CHAPTERS) return [];

  const chapters = starts.map((start, i) => ({
    ...start,
    endSeconds: starts[i + 1]?.startSeconds ?? durationSeconds,
  }));
  if (chapters.some((c) => c.endSeconds !== null && c.endSeconds - c.startSeconds < MIN_CHAPTER_SECONDS)) return [];
  return chapters;
}
