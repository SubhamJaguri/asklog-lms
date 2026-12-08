"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PlayerView, type PlayerData } from "@/components/player/PlayerView";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { api } from "@/lib/api";
import { signInHref } from "@/lib/auth";
import { lessonsOf } from "@/lib/course";
import { courseHref, lessonHref } from "@/lib/links";
import type { Lesson, Section, SectionDetail } from "@/lib/types";
import { useLoad, type Loaded } from "@/lib/useLoad";
import { useViewer } from "@/lib/viewer";
import styles from "@/components/player/Player.module.css";

type LearnData =
  | { status: "missing" }
  | { status: "signed-out"; slug: string; lessonId: string; startAt?: number }
  | { status: "ready"; data: PlayerData };

/** How many sections of the same topic in other streams to offer. */
const RELATED = 3;

/** The answer when it came, null when it failed: what is around a section is extra. */
function settled<T>(result: PromiseSettledResult<T>): T | null {
  return result.status === "fulfilled" ? result.value : null;
}

/**
 * What is around a section: its stream's sections, its main topic in other
 * streams, and what the learner has watched. Each is read on its own, so one
 * failing leaves the others, and the section plays whatever happens to them.
 * Without the stream's list, `neighbours` (the section and the ones next to it) stand in.
 */
async function around(section: Section | null, neighbours: Section[] = []) {
  const topic = section?.topics[0];
  const [stream, topicDetail, watched] = await Promise.allSettled([
    section ? api.stream(section.video.id) : null,
    topic ? api.topic(topic.slug) : null,
    api.watched(),
  ]);
  const others = (settled(topicDetail)?.sections ?? []).filter((s) => s.video.id !== section?.video.id).slice(0, RELATED);
  return {
    streamSections: settled(stream)?.sections ?? neighbours,
    related: topic && others.length > 0 ? { topic, sections: others } : undefined,
    watched: settled(watched) ?? [],
  };
}

/** A section with the ones just before and after it, in order. */
function neighboursOf(section: SectionDetail): Section[] {
  return [section.previous, section, section.next].filter((s): s is Section => s !== null);
}

/** A course lesson: needs a signed-in learner, as progress belongs to an account. */
async function loadLesson(slug: string, lessonId: string, signedIn: boolean, startAt?: number): Promise<LearnData> {
  const course = await api.course(slug);
  const found = course && lessonsOf(course).find((entry) => entry.lesson.id === lessonId)?.lesson;
  if (!course || !found) return { status: "missing" };
  if (!signedIn) return { status: "signed-out", slug, lessonId, startAt };
  // The section's details and a course video's chapters are extra: the lesson plays without them.
  const [progress, details, video] = await Promise.all([
    api.courseProgress(slug),
    found.kind === "section" ? api.section(found.section.id).catch(() => null) : null,
    found.kind === "video" ? api.stream(found.video.id).catch(() => null) : null,
  ]);
  const lesson: Lesson =
    found.kind === "video" && found.chapters.length === 0 && video ? { ...found, chapters: video.chapters } : found;
  const own = lesson.kind === "section" ? lesson.section : null;
  return {
    status: "ready",
    data: {
      lesson,
      section: details ?? undefined,
      course: { detail: course, progress },
      startAt,
      ...(await around(details ?? own, details ? neighboursOf(details) : own ? [own] : [])),
    },
  };
}

/** A section on its own, from search, a topic or a shared link: open to everyone, signed in or not. */
async function loadSection(id: string, startAt?: number): Promise<LearnData> {
  const section = await api.section(id);
  if (!section) return { status: "missing" };
  const lesson: Lesson = { kind: "section", id: section.id, title: section.title, section };
  return { status: "ready", data: { lesson, section, startAt, ...(await around(section, neighboursOf(section))) } };
}

/**
 * The player: `/learn?course=<slug>&lesson=<id>` for a course lesson, or
 * `/learn?section=<id>` for a section on its own. `t` starts it at a moment,
 * in seconds from the start of the video.
 */
export function Learn() {
  const params = useSearchParams();
  const slug = params.get("course");
  const lessonId = params.get("lesson");
  const sectionId = params.get("section");
  const t = Number(params.get("t") ?? Number.NaN);
  const startAt = Number.isFinite(t) && t >= 0 ? t : undefined;
  // A course lesson follows the live session: signing out (or in as someone
  // else) loads it again, and an answer for an earlier session never shows.
  const session = useViewer();
  const lessonMode = Boolean(slug && lessonId);
  const viewerId = session.status === "signed-in" ? session.viewer.id : null;
  const waiting = lessonMode && (session.status === "loading" || session.status === "unknown");
  const loaded = useLoad(
    async () => ({
      viewerId,
      // Nothing to load for a course lesson until the session is known.
      data: waiting
        ? null
        : await (slug && lessonId
            ? loadLesson(slug, lessonId, viewerId !== null, startAt)
            : sectionId
              ? loadSection(sectionId, startAt)
              : Promise.resolve<LearnData>({ status: "missing" })),
    }),
    [slug, lessonId, sectionId, startAt, viewerId, waiting],
  );
  const state: Loaded<LearnData> & { retry: () => void } =
    session.status === "unknown" && lessonMode
      ? { status: "error", error: null, retry: session.retry }
      : loaded.status === "error"
        ? loaded
        : loaded.status === "ready" && loaded.data.data && loaded.data.viewerId === viewerId
          ? { status: "ready", data: loaded.data.data, retry: loaded.retry }
          : { status: "loading", retry: loaded.retry };
  const data = state.status === "ready" && state.data.status === "ready" ? state.data.data : undefined;
  // Progress as the learner changes it here, over what the page loaded. It
  // belongs to one learner in one lesson: an answer that comes back after the
  // learner, course or lesson changed is dropped.
  const playing = `${viewerId ?? ""}/${slug ?? ""}/${lessonId ?? sectionId ?? ""}`;
  const current = useRef(playing);
  current.current = playing;
  const [changed, setChanged] = useState<{ key: string; course: NonNullable<PlayerData["course"]> }>();
  const course = changed?.key === playing ? changed.course : data?.course;

  useEffect(() => setChanged(undefined), [data]);
  useEffect(() => {
    if (data) document.title = `${data.lesson.title} · asklog learn`;
  }, [data]);

  if (state.status === "loading") {
    return (
      <main className={`container-wide ${styles.statePage}`}>
        <LoadingState label="Loading the player" />
      </main>
    );
  }
  if (state.status === "error") {
    return (
      <main className={`container-wide ${styles.statePage}`}>
        <ErrorState
          title="This did not load"
          actions={
            <Button variant="ink" onClick={state.retry}>
              Try again
            </Button>
          }
        >
          That is on us. Try again in a moment; search and topics still work.
        </ErrorState>
      </main>
    );
  }
  if (state.data.status === "missing") {
    return (
      <main className={`container-wide ${styles.statePage}`}>
        <EmptyState title="Nothing to play here" actions={<Button href="/">Search instead</Button>}>
          There is no lesson or section at this link. The course may have changed since it was shared.
        </EmptyState>
      </main>
    );
  }
  if (state.data.status === "signed-out") {
    const { slug: courseSlug, lessonId: id, startAt: at } = state.data;
    // A shared moment comes through sign-in with the learner.
    const back = at === undefined ? lessonHref(courseSlug, id) : `${lessonHref(courseSlug, id)}&t=${Math.floor(at)}`;
    return (
      <main className={`container-wide ${styles.statePage}`}>
        <EmptyState
          title="Sign in to follow this course"
          actions={
            <>
              <Button variant="ink" href={signInHref(back, "start-course")}>
                Sign in
              </Button>
              <Button href={courseHref(courseSlug)}>See the course</Button>
            </>
          }
        >
          Courses save your progress to your account.
        </EmptyState>
      </main>
    );
  }

  const ready = state.data.data;
  const onDone = async (id: string, done: boolean): Promise<boolean> => {
    if (!course) return false;
    const key = current.current;
    try {
      await api.markLesson(id, done);
    } catch {
      return false;
    }
    if (current.current !== key) return true;
    setChanged((previous) => {
      const base = previous?.key === key ? previous.course : course;
      const rest = base.progress.done.filter((d) => d !== id);
      return { key, course: { ...base, progress: { ...base.progress, done: done ? [...rest, id] : rest } } };
    });
    return true;
  };
  const onPosition = async (id: string, position: number): Promise<boolean> => {
    try {
      await api.saveLessonPosition(id, position);
      return true;
    } catch {
      return false;
    }
  };
  return (
    <main>
      <PlayerView
        // A new player for each lesson or section, so its time and end state start afresh.
        key={`${ready.course?.detail.slug ?? ""}/${ready.lesson.id}`}
        {...ready}
        course={course}
        onDone={onDone}
        onPosition={onPosition}
      />
    </main>
  );
}
