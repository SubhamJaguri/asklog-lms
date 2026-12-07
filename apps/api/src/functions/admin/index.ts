import {
  adminVideoResolveInput,
  adminVideoResolveOutput,
  adminVideosInput,
  adminVideosOutput,
  adminVideoUpdateInput,
  adminVideoUpdateOutput,
} from "@asklog-lms/contracts";
import type { AnyApiFunction } from "../../core/types.js";
import { db } from "../../db/client.js";
import { listVideos, resolveFlag, updateVideo } from "./videos.js";

// The streamer's admin. Every function here is `auth: "admin"`: the api
// refuses anyone else (src/core/execute.ts), whatever the web app shows.
// Schemas are in @asklog-lms/contracts (admin-*.ts).

export const group = "admin";

export const functions: AnyApiFunction[] = [
  {
    name: "videos",
    auth: "admin",
    inputSchema: adminVideosInput,
    outputSchema: adminVideosOutput,
    run: async (input) => listVideos(db(), input),
  },
  {
    name: "video-resolve",
    auth: "admin",
    inputSchema: adminVideoResolveInput,
    outputSchema: adminVideoResolveOutput,
    run: async ({ videoId, flaggedAt, resolution }) => resolveFlag(db(), videoId, flaggedAt, resolution),
  },
  {
    name: "video-update",
    auth: "admin",
    inputSchema: adminVideoUpdateInput,
    outputSchema: adminVideoUpdateOutput,
    run: async ({ videoId, ...change }, { caller }) => updateVideo(db(), videoId, change, caller.id),
  },
];
