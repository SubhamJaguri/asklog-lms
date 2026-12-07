import {
  adminCourseCreateInput,
  adminCourseCreateOutput,
  adminCourseDeleteInput,
  adminCourseDeleteOutput,
  adminCourseInput,
  adminCourseOutlineInput,
  adminCourseOutlineOutput,
  adminCourseOutput,
  adminCoursePublishInput,
  adminCoursePublishOutput,
  adminCoursesInput,
  adminCoursesOutput,
  adminCourseUpdateInput,
  adminCourseUpdateOutput,
  adminLibraryInput,
  adminLibraryOutput,
} from "@asklog-lms/contracts";
import type { AnyApiFunction } from "../../core/types.js";
import { db } from "../../db/client.js";
import { createCourse, deleteCourse, getCourse, library, listCourses, publishCourse, saveOutline, updateCourse } from "./courses.js";

// The streamer's admin. Every function here is `auth: "admin"`: the api
// refuses anyone else (src/core/execute.ts), whatever the web app shows.
// Schemas are in @asklog-lms/contracts (admin-*.ts).

export const group = "admin";

export const functions: AnyApiFunction[] = [
  {
    name: "courses",
    auth: "admin",
    inputSchema: adminCoursesInput,
    outputSchema: adminCoursesOutput,
    run: async () => ({ courses: await listCourses(db()) }),
  },
  {
    name: "course",
    auth: "admin",
    inputSchema: adminCourseInput,
    outputSchema: adminCourseOutput,
    run: async ({ courseId }) => getCourse(db(), courseId),
  },
  {
    name: "course-create",
    auth: "admin",
    inputSchema: adminCourseCreateInput,
    outputSchema: adminCourseCreateOutput,
    run: async (input) => createCourse(db(), input),
  },
  {
    name: "course-update",
    auth: "admin",
    inputSchema: adminCourseUpdateInput,
    outputSchema: adminCourseUpdateOutput,
    run: async (input) => updateCourse(db(), input),
  },
  {
    name: "course-outline",
    auth: "admin",
    inputSchema: adminCourseOutlineInput,
    outputSchema: adminCourseOutlineOutput,
    run: async (input) => saveOutline(db(), input),
  },
  {
    name: "course-publish",
    auth: "admin",
    inputSchema: adminCoursePublishInput,
    outputSchema: adminCoursePublishOutput,
    run: async ({ courseId, published }) => publishCourse(db(), courseId, published),
  },
  {
    name: "course-delete",
    auth: "admin",
    inputSchema: adminCourseDeleteInput,
    outputSchema: adminCourseDeleteOutput,
    run: async ({ courseId }) => {
      await deleteCourse(db(), courseId);
      return {};
    },
  },
  {
    name: "library",
    auth: "admin",
    inputSchema: adminLibraryInput,
    outputSchema: adminLibraryOutput,
    run: async (input) => library(db(), input),
  },
];
