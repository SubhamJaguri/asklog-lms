import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { seed } from "../scripts/sample-data.js";
import { createApp } from "../src/app.js";
import { db } from "../src/db/client.js";
import { channels, videos } from "../src/db/schema.js";
import { functions } from "../src/functions/index.js";
import { useTestDatabase } from "./helpers/database.js";

useTestDatabase();

let server: Server;
let base: string;
const video: Record<string, string> = {};

const WITHDRAWN = "Postgres connection limits, explained";
const POOLING = "Serverless runs Postgres out of connections. The fix";
const NEW = "A stream nobody has checked yet";

beforeAll(async () => {
  await seed(db());
  const [channel] = await db().select({ id: channels.id }).from(channels);
  await db().insert(videos).values({
    channelId: channel!.id,
    externalId: "sample00009",
    kind: "live",
    title: NEW,
    privacyStatus: "public",
    embeddable: true,
    availability: "available",
    durationSeconds: 3600,
    publishedAt: new Date("2026-12-05T18:00:00Z"),
  });
  for (const row of await db().select({ id: videos.id, title: videos.title }).from(videos)) video[row.title] = row.id;

  // The caller comes from a header here, standing in for the session cookie.
  const app = createApp({
    functions,
    resolveCaller: async (req) => {
      const id = req.headers["x-test-user"];
      if (typeof id !== "string") return null;
      return { id, role: id === "subham" ? "admin" : "learner" };
    },
  });
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

beforeEach(async () => {
  // As the ingest leaves it: the withdrawn video a course uses is flagged.
  await db().update(videos).set({ flaggedAt: null, flagResolvedAt: null, resolution: null });
  await db()
    .update(videos)
    .set({ flaggedAt: new Date("2026-12-01T02:01:00Z") })
    .where(eq(videos.id, video[WITHDRAWN]!));
  await db().update(videos).set({ playbackConfirmedAt: null, playbackConfirmedBy: null, excluded: false }).where(eq(videos.id, video[NEW]!));
});

async function call(fn: string, data: unknown, user: string | null = "subham") {
  const response = await fetch(`${base}/${fn}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(user && { "x-test-user": user }) },
    body: JSON.stringify(data),
  });
  return response.json();
}

const refused = (errorCode: string) => ({ status: "error", errorCode });

describe("admin video functions", () => {
  it("ask for sign-in, and refuse anyone but an admin", async () => {
    for (const [fn, data] of [
      ["admin/videos", {}],
      ["admin/video-resolve", { videoId: video[WITHDRAWN], resolution: "Replaced it" }],
      ["admin/video-update", { videoId: video[NEW], playbackConfirmed: true }],
    ] as const) {
      expect(await call(fn, data, null)).toMatchObject(refused("UNAUTHENTICATED"));
      expect(await call(fn, data, "ana")).toMatchObject(refused("FORBIDDEN"));
    }
    const [row] = await db().select().from(videos).where(eq(videos.id, video[WITHDRAWN]!));
    expect(row!.flagResolvedAt).toBeNull();
  });
});

describe("admin/videos", () => {
  it("lists open flags by default, with the courses that use each video", async () => {
    const { output } = await call("admin/videos", {});
    expect(output.flaggedCount).toBe(1);
    expect(output.videos).toHaveLength(1);
    expect(output.videos[0]).toMatchObject({
      title: WITHDRAWN,
      availability: "unavailable",
      unavailableReason: "removed",
      visible: false,
      flaggedAt: "2026-12-01T02:01:00.000Z",
      courses: [{ slug: "ship-to-k3s", status: "published" }],
    });
  });

  it("lists videos waiting for playback confirmation, and all videos newest first", async () => {
    const unconfirmed = await call("admin/videos", { filter: "unconfirmed" });
    expect(unconfirmed.output.videos.map((v: { title: string }) => v.title)).toEqual([NEW]);
    const all = await call("admin/videos", { filter: "all", limit: 2 });
    expect(all.output.videos[0].title).toBe(NEW);
    expect(all.output.page).toEqual({ limit: 2, offset: 0, hasMore: true });
    // A course's section lesson counts as using its video.
    const pooling = (await call("admin/videos", { filter: "all" })).output.videos.find((v: { title: string }) => v.title === POOLING);
    expect(pooling.courses.map((c: { slug: string }) => c.slug)).toEqual(["ship-to-k3s"]);
  });
});

describe("admin/video-resolve", () => {
  it("resolves an open flag, saying how", async () => {
    const answer = await call("admin/video-resolve", { videoId: video[WITHDRAWN], resolution: "  Replaced the lesson  " });
    expect(answer.output).toMatchObject({ resolution: "Replaced the lesson", flagResolvedAt: expect.any(String) });
    expect((await call("admin/videos", {})).output).toMatchObject({ videos: [], flaggedCount: 0 });
  });

  it("refuses a video with no open flag, an empty resolution, or a missing video", async () => {
    await call("admin/video-resolve", { videoId: video[WITHDRAWN], resolution: "Replaced" });
    expect(await call("admin/video-resolve", { videoId: video[WITHDRAWN], resolution: "Again" })).toMatchObject(refused("CONFLICT"));
    expect(await call("admin/video-resolve", { videoId: video[POOLING], resolution: "Nothing" })).toMatchObject(refused("CONFLICT"));
    expect(await call("admin/video-resolve", { videoId: video[NEW], resolution: "   " })).toMatchObject(refused("INVALID_INPUT"));
    expect(
      await call("admin/video-resolve", { videoId: "00000000-0000-4000-8000-000000000000", resolution: "x" }),
    ).toMatchObject(refused("NOT_FOUND"));
  });
});

describe("admin/video-update", () => {
  it("confirms playback as the admin, which shows the video to viewers", async () => {
    expect(await call("catalog/video", { id: video[NEW] }, null)).toMatchObject(refused("NOT_FOUND"));
    const answer = await call("admin/video-update", { videoId: video[NEW], playbackConfirmed: true });
    expect(answer.output).toMatchObject({ playbackConfirmedBy: "subham", visible: true });
    expect(await call("catalog/video", { id: video[NEW] }, null)).toMatchObject({ status: "ok" });

    // Confirming again keeps the first confirmation.
    const again = await call("admin/video-update", { videoId: video[NEW], playbackConfirmed: true });
    expect(again.output.playbackConfirmedAt).toBe(answer.output.playbackConfirmedAt);
  });

  it("hides a video by hand and withdraws a confirmation", async () => {
    await call("admin/video-update", { videoId: video[NEW], playbackConfirmed: true });
    const hidden = await call("admin/video-update", { videoId: video[NEW], excluded: true });
    expect(hidden.output).toMatchObject({ excluded: true, visible: false, playbackConfirmedBy: "subham" });
    const withdrawn = await call("admin/video-update", { videoId: video[NEW], playbackConfirmed: false, excluded: false });
    expect(withdrawn.output).toMatchObject({ excluded: false, playbackConfirmedAt: null, playbackConfirmedBy: null, visible: false });
  });

  it("refuses an empty change or a missing video", async () => {
    expect(await call("admin/video-update", { videoId: video[NEW] })).toMatchObject(refused("INVALID_INPUT"));
    expect(
      await call("admin/video-update", { videoId: "00000000-0000-4000-8000-000000000000", excluded: true }),
    ).toMatchObject(refused("NOT_FOUND"));
  });
});
