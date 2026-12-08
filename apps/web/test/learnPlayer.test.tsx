import { act, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Learn } from "@/components/Learn";
import { api } from "@/lib/api";
import type { ViewerState } from "@/lib/viewer";
import { loadYouTube } from "@/lib/youtube";
import { router } from "./helpers/navigation";
import { FakePlayer, STATE, fakeYT } from "./helpers/youtube";

vi.mock("@/lib/youtube", () => ({ loadYouTube: vi.fn() }));
const session = vi.hoisted(() => ({ current: { status: "loading" } as ViewerState }));
vi.mock("@/lib/viewer", () => ({ useViewer: () => session.current }));

const learnerA: ViewerState = { status: "signed-in", viewer: { id: "a", name: "A" } };
const learnerB: ViewerState = { status: "signed-in", viewer: { id: "b", name: "B" } };
// Lesson 6 plays 3:02:15 to 3:11:50 of its stream; the sample learner saved 3:04:02.
const LESSON_END = 3 * 3600 + 11 * 60 + 50;

/** A promise the test settles by hand. */
function later<T>() {
  let settle!: (value: T) => void;
  let fail!: (error: unknown) => void;
  const promise = new Promise<T>((resolve, reject) => {
    settle = resolve;
    fail = reject;
  });
  return { promise, settle, fail };
}

beforeEach(() => {
  FakePlayer.made = [];
  vi.mocked(loadYouTube).mockResolvedValue(fakeYT);
  router.push.mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
  session.current = { status: "loading" };
});

async function open(url: string) {
  window.history.replaceState(null, "", url);
  const page = render(<Learn />);
  await screen.findByRole("heading", { level: 1 });
  await act(async () => undefined);
  return page;
}

const lesson6 = "/learn?course=postgres-in-production&lesson=lesson-6";

describe("Learn, a section on its own", () => {
  it("plays for a signed-out visitor, whatever the extras do", async () => {
    session.current = { status: "signed-out" };
    vi.spyOn(api, "watched").mockRejectedValue(new Error("down"));
    vi.spyOn(api, "topic").mockRejectedValue(new Error("down"));
    vi.spyOn(api, "stream").mockRejectedValue(new Error("down"));
    await open("/learn?section=oct23-serverless");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Why serverless runs Postgres out of connections");
    expect(FakePlayer.made).toHaveLength(1);
    // Without the stream's list, the sections next to it still show.
    const stream = screen.getByRole("region", { name: /In this stream/ });
    expect(within(stream).getAllByRole("link").map((a) => a.textContent)).toEqual([
      expect.stringContaining("Why I skip AWS managed services"),
      expect.stringContaining("Why serverless runs Postgres out of connections"),
      expect.stringContaining("pgBouncer in front of Postgres, on the VPS"),
    ]);
  });
});

describe("Learn, a course lesson", () => {
  it("keeps a shared moment through sign-in", async () => {
    session.current = { status: "signed-out" };
    window.history.replaceState(null, "", `${lesson6}&t=11100`);
    render(<Learn />);
    const signIn = await screen.findByRole("link", { name: "Sign in" });
    expect(new URL(signIn.getAttribute("href")!, "https://x.test").searchParams.get("next")).toBe(`${lesson6}&t=11100`);
  });

  it("plays the next lesson only once the end is saved as done, with a retry when it is not", async () => {
    session.current = learnerA;
    const saves = [later<void>(), later<void>()];
    const mark = vi.spyOn(api, "markLesson").mockImplementation(() => saves[mark.mock.calls.length - 1]!.promise);
    await open(lesson6);

    act(() => FakePlayer.last().emit(STATE.PAUSED, LESSON_END));
    expect(screen.getByText("Saving your progress…")).toBeTruthy();
    expect(screen.queryByText(/Play next in/)).toBeNull();

    await act(async () => saves[0]!.fail(new Error("down")));
    expect(screen.getByText(/Could not save that this lesson is done/)).toBeTruthy();
    expect(screen.queryByText(/Play next in/)).toBeNull();

    await act(async () => screen.getByRole("button", { name: "Try again" }).click());
    await act(async () => saves[1]!.settle());
    expect(screen.getByText("Play next in 3")).toBeTruthy();
    expect(mark).toHaveBeenCalledTimes(2);
  });

  it("drops a Mark done answer that comes back for an earlier learner", async () => {
    session.current = learnerA;
    const save = later<void>();
    vi.spyOn(api, "markLesson").mockReturnValue(save.promise);
    const page = await open(lesson6);
    act(() => screen.getByRole("button", { name: "Mark done" }).click());

    session.current = learnerB;
    page.rerender(<Learn />);
    await screen.findByRole("heading", { level: 1 });
    await act(async () => save.settle());
    expect(screen.getByRole("navigation", { name: "Course" }).textContent).toContain("5 / 13 done");
  });

  it("saves the place one request at a time, keeping it until the api has it", async () => {
    session.current = learnerA;
    const saves = [later<void>(), later<void>()];
    const save = vi.spyOn(api, "saveLessonPosition").mockImplementation(() => saves[save.mock.calls.length - 1]!.promise);
    await open(lesson6);
    const player = FakePlayer.last();
    const start = player.time;

    act(() => player.emit(STATE.PAUSED, start + 15));
    act(() => player.emit(STATE.PAUSED, start + 30));
    expect(save.mock.calls).toEqual([["lesson-6", start + 15]]);

    // A refused save is not counted: the next tick tries again from where playback is.
    await act(async () => saves[0]!.fail(new Error("down")));
    act(() => player.emit(STATE.PAUSED, start + 31));
    expect(save.mock.calls.at(-1)).toEqual(["lesson-6", start + 31]);
  });
});
