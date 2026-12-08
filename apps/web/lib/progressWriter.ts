// The learner's progress writes. Each carries a sequence number that only
// goes up, and the api applies a write only when it is newer than the one
// that set what it has, so a request that lands late (one the client stopped
// waiting for, say) never undoes a later one. On top of that the writer keeps
// it simple: one request at a time, in order, a waiting place replaced by a
// newer one in the same lesson. There is one writer per learner; it is
// retired when their session ends or changes, and a retired writer sends
// nothing more.

import { api, type Api } from "./api";

export interface ProgressWriter {
  /**
   * Saves where the learner is, in seconds from the start of the video. A
   * place in the same lesson still waiting its turn is replaced by the newer
   * one. Resolves true
   * once that place (or a newer one) is saved, false when it failed or was dropped.
   */
  position(lessonId: string, seconds: number): Promise<boolean>;
  /** Marks a lesson done or not, after every write before it, and before every write after it. Resolves true once saved. */
  mark(lessonId: string, done: boolean): Promise<boolean>;
  /** Drops the writes that have not started; the learner's session ended or changed. */
  close(): void;
}

let lastSeq = 0;

/** The next write's number: the time in microseconds, and always above the last. */
export function nextSeq(now = Date.now()): number {
  lastSeq = Math.max(lastSeq + 1, now * 1000);
  return lastSeq;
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
      if (waiting?.lessonId === lessonId) {
        waiting.seconds = seconds;
        return waiting.saved;
      }
      const entry = { lessonId, seconds, saved: Promise.resolve(false) };
      entry.saved = run(() => {
        // From here a newer place queues behind this request.
        if (waiting === entry) waiting = undefined;
        return target.saveLessonPosition(entry.lessonId, entry.seconds, nextSeq());
      });
      waiting = entry;
      return entry.saved;
    },
    mark(lessonId, done) {
      // A mark is a barrier: a place asked for after it queues behind it,
      // rather than joining a place queued before it.
      waiting = undefined;
      return run(() => target.markLesson(lessonId, done, nextSeq()));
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

/** Retires the current writer: the learner's session ended or changed. Nothing it still holds is sent. */
export function retireProgressWriter(): void {
  current?.writer.close();
  current = undefined;
}
