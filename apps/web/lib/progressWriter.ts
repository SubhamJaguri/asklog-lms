// The learner's progress writes: one request at a time, in the order they
// were asked for. Every write moves a course's resume point, so a late answer
// from an earlier write must never land after a newer one, across lessons,
// player mounts and visits to the course. There is one writer per learner for
// the page's lifetime; a different learner closes the one before.

import { api, type Api } from "./api";

export interface ProgressWriter {
  /**
   * Saves where the learner is, in seconds from the start of the video. A
   * place still waiting its turn is replaced by the newer one. Resolves true
   * once that place (or a newer one) is saved, false when it failed or was dropped.
   */
  position(lessonId: string, seconds: number): Promise<boolean>;
  /** Marks a lesson done or not, after every write before it, and before every write after it. Resolves true once saved. */
  mark(lessonId: string, done: boolean): Promise<boolean>;
  /** Drops the writes that have not started; the learner changed. */
  close(): void;
}

export function progressWriter(target: Pick<Api, "saveLessonPosition" | "markLesson">): ProgressWriter {
  let tail: Promise<unknown> = Promise.resolve();
  let closed = false;
  let waiting: { lessonId: string; seconds: number; saved: Promise<boolean> } | undefined;

  const run = (write: () => Promise<void>): Promise<boolean> => {
    const turn = tail.then(async () => {
      if (closed) return false;
      try {
        await write();
        return true;
      } catch {
        return false;
      }
    });
    tail = turn;
    return turn;
  };

  return {
    position(lessonId, seconds) {
      if (waiting) {
        waiting.lessonId = lessonId;
        waiting.seconds = seconds;
        return waiting.saved;
      }
      const entry = { lessonId, seconds, saved: Promise.resolve(false) };
      entry.saved = run(() => {
        // From here a newer place queues behind this request.
        if (waiting === entry) waiting = undefined;
        return target.saveLessonPosition(entry.lessonId, entry.seconds);
      });
      waiting = entry;
      return entry.saved;
    },
    mark(lessonId, done) {
      // A mark is a barrier: a place asked for after it queues behind it,
      // rather than joining a place queued before it.
      waiting = undefined;
      return run(() => target.markLesson(lessonId, done));
    },
    close() {
      closed = true;
      waiting = undefined;
    },
  };
}

let current: { learner: string; writer: ProgressWriter } | undefined;

/**
 * The writer for `learner`, the same one for as long as they stay signed in,
 * so a write still on its way always goes before the next player's. A new
 * learner closes the previous writer: nothing queued for them is sent with
 * the new session.
 */
export function progressWriterFor(learner: string, target: Pick<Api, "saveLessonPosition" | "markLesson"> = api): ProgressWriter {
  if (current?.learner !== learner) {
    current?.writer.close();
    current = { learner, writer: progressWriter(target) };
  }
  return current.writer;
}

/** Forgets the current writer. For tests. */
export function resetProgressWriters(): void {
  current?.writer.close();
  current = undefined;
}
