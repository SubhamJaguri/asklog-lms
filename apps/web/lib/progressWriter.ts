// The learner's progress writes for one course: one request at a time, in
// the order they were asked for, and none started after the learner or the
// course changes. Every write moves the course's resume point, so a late
// answer from an earlier write must never land after a newer one.

import type { Api } from "./api";

export interface ProgressWriter {
  /**
   * Saves where the learner is, in seconds from the start of the video. A
   * place still waiting its turn is replaced by the newer one. Resolves true
   * once that place (or a newer one) is saved, false when it failed or was dropped.
   */
  position(lessonId: string, seconds: number): Promise<boolean>;
  /** Marks a lesson done or not, after every write before it. Resolves true once saved. */
  mark(lessonId: string, done: boolean): Promise<boolean>;
  /** Drops the writes that have not started; the learner or course changed. */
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
      return run(() => target.markLesson(lessonId, done));
    },
    close() {
      closed = true;
      waiting = undefined;
    },
  };
}
