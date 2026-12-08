import { describe, expect, it, vi } from "vitest";
import { nextSeq, progressWriter, progressWriterFor, retireProgressWriter } from "@/lib/progressWriter";

/** An api whose requests the test answers one by one. */
function slowApi() {
  const calls: { what: string; settle: () => void; fail: () => void }[] = [];
  const request = (what: string) =>
    new Promise<void>((resolve, reject) => calls.push({ what, settle: resolve, fail: () => reject(new Error("down")) }));
  return {
    calls,
    api: {
      saveLessonPosition: vi.fn((id: string, seconds: number, _seq: number) => request(`position ${id} ${seconds}`)),
      markLesson: vi.fn((id: string, done: boolean, _seq: number) => request(`mark ${id} ${done}`)),
    },
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("progressWriter", () => {
  it("sends one write at a time, in order, across lessons", async () => {
    const { api, calls } = slowApi();
    const writer = progressWriter(api);
    const first = writer.position("lesson-1", 100);
    await flush();
    const second = writer.position("lesson-2", 5);
    await flush();
    // The next lesson's place waits for the previous lesson's.
    expect(calls.map((c) => c.what)).toEqual(["position lesson-1 100"]);
    calls[0]!.settle();
    expect(await first).toBe(true);
    await flush();
    expect(calls.map((c) => c.what)).toEqual(["position lesson-1 100", "position lesson-2 5"]);
    calls[1]!.settle();
    expect(await second).toBe(true);
  });

  it("numbers each write above the one before, in the order sent", async () => {
    const { api, calls } = slowApi();
    const writer = progressWriter(api);
    void writer.position("lesson-1", 10);
    void writer.mark("lesson-1", true);
    for (let i = 0; i < 2; i++) {
      await flush();
      calls[i]?.settle();
    }
    const position = api.saveLessonPosition.mock.calls[0]![2] as number;
    const mark = api.markLesson.mock.calls[0]![2] as number;
    expect(mark).toBeGreaterThan(position);
    // The same millisecond still counts up.
    expect(nextSeq(1000)).toBeLessThan(nextSeq(1000));
  });

  it("replaces only a place in the same lesson", async () => {
    const { api, calls } = slowApi();
    const writer = progressWriter(api);
    void writer.position("lesson-1", 10);
    await flush();
    void writer.position("lesson-1", 20);
    void writer.position("lesson-1", 25);
    // Another course's lesson keeps its own place.
    void writer.position("other-course-lesson", 5);
    for (let i = 0; i < 3; i++) {
      await flush();
      calls[i]?.settle();
    }
    await flush();
    expect(calls.map((c) => c.what)).toEqual([
      "position lesson-1 10",
      "position lesson-1 25",
      "position other-course-lesson 5",
    ]);
  });

  it("replaces a place still waiting with the newer one", async () => {
    const { api, calls } = slowApi();
    const writer = progressWriter(api);
    void writer.mark("lesson-1", true);
    await flush();
    const older = writer.position("lesson-2", 10);
    const newer = writer.position("lesson-2", 20);
    calls[0]!.settle();
    await flush();
    expect(calls.map((c) => c.what)).toEqual(["mark lesson-1 true", "position lesson-2 20"]);
    calls[1]!.settle();
    expect([await older, await newer]).toEqual([true, true]);
  });

  it("says when a write failed, and goes on with the next", async () => {
    const { api, calls } = slowApi();
    const writer = progressWriter(api);
    const failed = writer.mark("lesson-1", true);
    const next = writer.position("lesson-1", 30);
    await flush();
    calls[0]!.fail();
    expect(await failed).toBe(false);
    await flush();
    calls[1]!.settle();
    expect(await next).toBe(true);
  });

  it("starts nothing once closed", async () => {
    const { api, calls } = slowApi();
    const writer = progressWriter(api);
    void writer.position("lesson-1", 10);
    const dropped = writer.mark("lesson-1", true);
    await flush();
    writer.close();
    calls[0]!.settle();
    expect(await dropped).toBe(false);
    expect(calls).toHaveLength(1);
  });

  it("keeps a mark between the places around it", async () => {
    const { api, calls } = slowApi();
    const writer = progressWriter(api);
    void writer.position("lesson-6", 10);
    await flush();
    void writer.position("lesson-6", 20);
    void writer.mark("lesson-6", true);
    void writer.position("lesson-7", 5);
    for (let i = 0; i < 4; i++) {
      await flush();
      calls[i]?.settle();
    }
    await flush();
    expect(calls.map((c) => c.what)).toEqual([
      "position lesson-6 10",
      "position lesson-6 20",
      "mark lesson-6 true",
      "position lesson-7 5",
    ]);
  });
});

describe("progressWriterFor", () => {
  it("keeps one writer per learner, and closes it for the next learner", async () => {
    retireProgressWriter();
    const { api, calls } = slowApi();
    const a = progressWriterFor("a", api);
    expect(progressWriterFor("a", api)).toBe(a);
    void a.position("lesson-1", 10);
    const queued = a.mark("lesson-1", true);
    await flush();

    const b = progressWriterFor("b", api);
    expect(b).not.toBe(a);
    calls[0]!.settle();
    // What was queued for learner a is never sent with learner b's session.
    expect(await queued).toBe(false);
    expect(calls).toHaveLength(1);
    retireProgressWriter();
  });

  it("is retired when the learner signs out, from any page", async () => {
    // Whatever sign-out's own request answers: the writer is retired before it is sent.
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
    const auth = await import("@/lib/auth");
    const { api, calls } = slowApi();
    const writer = progressWriterFor("a", api);
    void writer.position("lesson-1", 10);
    const queued = writer.mark("lesson-1", true);
    await flush();
    await auth.signOut();
    calls[0]!.settle();
    expect(await queued).toBe(false);
    expect(calls).toHaveLength(1);
    expect(progressWriterFor("a", api)).not.toBe(writer);
    retireProgressWriter();
    vi.unstubAllGlobals();
  });
});
