/** One chapter of a video, as listed in its YouTube description. */
export interface Chapter {
  title: string;
  startSeconds: number;
  /** The next chapter's start, or the video's end for the last one. */
  endSeconds: number;
}

// A timestamp at the start of a line: "0:00", "05:30", "1:02:03", optionally
// in brackets or parentheses and after a list marker, followed by the title
// (with an optional separator such as "-", "–", "—", ":" or "|").
const CHAPTER_LINE =
  /^\s*(?:[-*•▶►]\s*)?[[(]?((?:\d{1,2}:)?\d{1,2}:\d{2})[\])]?\s*(?:[-–—:|]\s*)?(\S.*?)\s*$/u;

// YouTube's own rules for when a description's timestamps become chapters:
// the first is at 0:00, there are at least three, and each lasts 10 seconds
// or more.
const MIN_CHAPTERS = 3;
const MIN_CHAPTER_SECONDS = 10;

/** "1:02:03" -> 3723. Returns null for a malformed timestamp. */
export function parseTimestamp(text: string): number | null {
  const parts = text.split(":").map(Number);
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !Number.isInteger(p))) {
    return null;
  }
  const [h, m, s] = parts.length === 3 ? parts : [0, ...parts];
  if (m === undefined || s === undefined || h === undefined) return null;
  if (s > 59 || (parts.length === 3 && m > 59)) return null;
  return h * 3600 + m * 60 + s;
}

/**
 * The chapters in a video description, by the rules YouTube applies itself,
 * so the result matches the chapters viewers see on YouTube. Returns an empty
 * list when the description has no valid chapter list.
 *
 * Only the first run of timestamped lines that starts at 0:00 is read, so a
 * later list (say, "links mentioned at 12:30") does not join it.
 */
export function parseChapters(description: string, durationSeconds: number): Chapter[] {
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
  if (chapters.some((c) => c.endSeconds - c.startSeconds < MIN_CHAPTER_SECONDS)) return [];
  return chapters;
}
