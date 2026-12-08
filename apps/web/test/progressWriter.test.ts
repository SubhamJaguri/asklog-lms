import { describe, expect, it, vi } from "vitest";
import { progressWriter } from "@/lib/progressWriter";

/** An api whose requests the test answers one by one. */
function slowApi() {
  const calls: { what: string; settle: () => void; fail: () => void }[] = [];
  const request = (what: string) =>
    new Promise<void>((resolve, reject) => calls.push({ what, settle: resolve, fail: () => reject(new Error("down")) }));
  return {
    calls,
    api: {
      saveLessonPosition: vi.fn((id: string, seconds: number) => request(`position ${id} ${seconds}`)),
      markLesson: vi.fn((id: string, done: boolean) => request(`mark ${id} ${done}`)),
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
});
