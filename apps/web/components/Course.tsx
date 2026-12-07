"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { CourseView } from "@/components/course/CourseView";
import styles from "@/components/course/CourseView.module.css";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { api, type Viewer } from "@/lib/api";
import type { CourseDetail, LessonProgress } from "@/lib/types";
import { useLoad } from "@/lib/useLoad";

interface CourseData {
  course: CourseDetail | null;
  progress: LessonProgress;
  viewer: Viewer | null;
}

async function loadCourse(slug: string): Promise<CourseData> {
  const [course, viewer] = await Promise.all([api.course(slug), api.viewer()]);
  // Progress belongs to an account: signed out, nothing is done yet.
  const progress = course && viewer ? await api.courseProgress(slug) : { done: [], resume: null };
  return { course, progress, viewer };
}

/** A course: its goal, progress, modules of lessons, and the streams it draws from. */
export function Course() {
  const slug = useSearchParams().get("slug") ?? "";
  const state = useLoad(() => loadCourse(slug), [slug]);
  const course = state.status === "ready" ? state.data.course : null;

  useEffect(() => {
    if (course) document.title = `${course.title} · asklog learn`;
  }, [course]);

  if (state.status === "loading") {
    return (
      <main className={`container ${styles.page}`}>
        <LoadingState label="Loading the course" />
      </main>
    );
  }
  if (state.status === "error") {
    return (
      <main className={`container ${styles.page}`}>
        <ErrorState
          title="This course did not load"
          actions={
            <>
              <Button variant="ink" onClick={state.retry}>
                Try again
              </Button>
              <Button variant="outline" href="/courses">
                All courses
              </Button>
            </>
          }
        >
          That is on us. Try again in a moment; search and topics still work.
        </ErrorState>
      </main>
    );
  }
  if (!state.data.course) {
    return (
      <main className={`container ${styles.page}`}>
        <EmptyState title="No course here" actions={<Button href="/courses">See all courses</Button>}>
          There is no course at this link. It may have been renamed or taken down.
        </EmptyState>
      </main>
    );
  }
  return (
    <main>
      <CourseView course={state.data.course} progress={state.data.progress} viewer={state.data.viewer} />
    </main>
  );
}
