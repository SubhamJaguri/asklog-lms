"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PlayerView, type PlayerData } from "@/components/player/PlayerView";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { api } from "@/lib/api";
import { signInHref } from "@/lib/auth";
import { lessonsOf } from "@/lib/course";
import { courseHref, lessonHref } from "@/lib/links";
import type { Lesson, Section } from "@/lib/types";
import { useLoad, type Loaded } from "@/lib/useLoad";
import { useViewer } from "@/lib/viewer";
import styles from "@/components/player/Player.module.css";

type LearnData =
  | { status: "missing" }
  | { status: "signed-out"; slug: string; lessonId: string }
  | { status: "ready"; data: PlayerData };

/** How many sections of the same topic in other streams to offer. */
const RELATED = 3;

/** A section's stream, its main topic in other streams, and what the learner has watched. */
async function around(section: Section | null) {
  if (!section) return { streamSections: [] as Section[], related: undefined, watched: await api.watched() };
  const topic = section.topics[0];
  const [stream, topicDetail, watched] = await Promise.all([
    api.stream(section.video.id),
    topic ? api.topic(topic.slug) : null,
    api.watched(),
  ]);
  const others = (topicDetail?.sections ?? []).filter((s) => s.video.id !== section.video.id).slice(0, RELATED);
  return {
    streamSections: stream?.sections ?? [],
    related: topic && others.length > 0 ? { topic, sections: others } : undefined,
    watched,
  };
}

/** A course lesson: needs a signed-in learner, as progress belongs to an account. */
async function loadLesson(slug: string, lessonId: string, signedIn: boolean, startAt?: number): Promise<LearnData> {
  const course = await api.course(slug);
  const lesson = course && lessonsOf(course).find((entry) => entry.lesson.id === lessonId)?.lesson;
  if (!course || !lesson) return { status: "missing" };
  if (!signedIn) return { status: "signed-out", slug, lessonId };
  const [progress, section] = await Promise.all([
    api.courseProgress(slug),
    lesson.kind === "section" ? api.section(lesson.section.id) : null,
  ]);
  return {
    status: "ready",
    data: {
      lesson,
      section: section ?? undefined,
      course: { detail: course, progress },
      startAt,
      // The lesson's own section when the api has no details for it: its stream still shows.
      ...(await around(section ?? (lesson.kind === "section" ? lesson.section : null))),
    },
  };
}

/** A section on its own, from search or a shared link: open to everyone. */
async function loadSection(id: string, startAt?: number): Promise<LearnData> {
  const section = await api.section(id);
  if (!section) return { status: "missing" };
  const lesson: Lesson = { kind: "section", id: section.id, title: section.title, section };
  return { status: "ready", data: { lesson, section, startAt, ...(await around(section)) } };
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
  // Progress as the learner changes it here, over what the page loaded.
  const [changed, setChanged] = useState<PlayerData["course"]>();
  const data = state.status === "ready" && state.data.status === "ready" ? state.data.data : undefined;
  const course = changed ?? data?.course;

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
    const { slug: courseSlug, lessonId: id } = state.data;
    return (
      <main className={`container-wide ${styles.statePage}`}>
        <EmptyState
          title="Sign in to follow this course"
          actions={
            <>
              <Button variant="ink" href={signInHref(lessonHref(courseSlug, id), "start-course")}>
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
  const onDone = async (id: string, done: boolean) => {
    if (!course) return;
    await api.markLesson(id, done);
    const rest = course.progress.done.filter((d) => d !== id);
    setChanged({ ...course, progress: { ...course.progress, done: done ? [...rest, id] : rest } });
  };
  return (
    <main>
      <PlayerView
        // A new player for each lesson or section, so its time and end state start afresh.
        key={`${ready.course?.detail.slug ?? ""}/${ready.lesson.id}`}
        {...ready}
        course={course}
        onDone={onDone}
        onPosition={(id, position) => void api.saveLessonPosition(id, position)}
      />
    </main>
  );
}
