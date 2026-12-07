import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CourseView } from "@/components/course/CourseView";
import { courseDetails, lessonProgress } from "@/lib/fixtures";
import type { CourseDetail } from "@/lib/types";

const course = courseDetails[0]!;
const progress = lessonProgress["postgres-in-production"]!;
const viewer = { name: "Learner" };

describe("CourseView", () => {
  it("asks a signed-out visitor to sign in, coming back to the course", () => {
    render(<CourseView course={course} progress={{ done: [], resume: null }} viewer={null} />);
    expect(screen.getByRole("link", { name: "Sign in to start" }).getAttribute("href")).toBe(
      "/sign-in?next=%2Fcourse%3Fslug%3Dpostgres-in-production&intent=start-course",
    );
  });

  it("resumes the lesson at the saved place", () => {
    render(<CourseView course={course} progress={progress} viewer={viewer} />);
    const resume = screen.getByRole("link", { name: /Resume/ });
    // Until the player ships, the lesson plays on YouTube from the saved place (3:04:02).
    expect(resume.getAttribute("href")).toContain("&t=11042s");
  });

  it("offers no action when no lesson can play", () => {
    const none: CourseDetail = {
      ...course,
      modules: [{ id: "m", title: "Gone", lessons: [{ kind: "unavailable", id: "l", title: "Gone", reason: "removed" }] }],
    };
    render(<CourseView course={none} progress={{ done: [], resume: null }} viewer={viewer} />);
    expect(screen.getAllByText("No lesson in this course can play right now.").length).toBeGreaterThan(0);
    expect(screen.queryByText(/Course finished/)).toBeNull();
    expect(screen.queryByRole("link", { name: /Start course|Resume/ })).toBeNull();
  });
});
