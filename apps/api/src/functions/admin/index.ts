import {
  adminSessionInput,
  adminSessionOutput,
  adminTopicSectionUpdateInput,
  adminTopicSectionUpdateOutput,
  adminTopicsInput,
  adminTopicsOutput,
  adminTopicUpdateInput,
  adminTopicUpdateOutput,
} from "@asklog-lms/contracts";
import type { AnyApiFunction } from "../../core/types.js";
import { db } from "../../db/client.js";
import { listTopics, updateTopic, updateTopicSection } from "./topics.js";

// The streamer's admin. Every function here is `auth: "admin"`: the api
// refuses anyone else (src/core/execute.ts), whatever the web app shows.
// Schemas are in @asklog-lms/contracts (admin.ts).

export const group = "admin";

export const functions: AnyApiFunction[] = [
  {
    name: "session",
    auth: "admin",
    inputSchema: adminSessionInput,
    outputSchema: adminSessionOutput,
    run: async (_input, { caller }) => ({ id: caller.id, role: caller.role }),
  },
  {
    name: "topics",
    auth: "admin",
    inputSchema: adminTopicsInput,
    outputSchema: adminTopicsOutput,
    run: async (input) => listTopics(db(), input),
  },
  {
    name: "topic-update",
    auth: "admin",
    inputSchema: adminTopicUpdateInput,
    outputSchema: adminTopicUpdateOutput,
    run: async ({ topicId, ...change }) => updateTopic(db(), topicId, change),
  },
  {
    name: "topic-section-update",
    auth: "admin",
    inputSchema: adminTopicSectionUpdateInput,
    outputSchema: adminTopicSectionUpdateOutput,
    run: async ({ topicId, sectionId, status }) => updateTopicSection(db(), topicId, sectionId, status),
  },
];
