/**
 * Sample content for local development (`pnpm db:seed`) and the tests:
 * replaces every catalog row with one channel, four videos (one withdrawn),
 * sections, topics and a published course. Every value is made up, YouTube
 * ids included. Learners' rows (progress, enrollments) go too, as they point
 * at the catalog; accounts stay.
 */
import { inArray } from "drizzle-orm";
import type { Db } from "../src/db/client.js";
import {
  categories,
  channels,
  courseEnrollments,
  courseModules,
  courses,
  ingestRuns,
  lessons,
  progress,
  sectionTopics,
  sections,
  topicPrerequisites,
  topics,
  videos,
} from "../src/db/schema.js";

const available = {
  privacyStatus: "public",
  embeddable: true,
  availability: "available",
  playbackConfirmedAt: new Date("2026-12-01T09:00:00Z"),
  playbackConfirmedBy: "streamer",
} as const;

export async function seed(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    // Children first. DELETE, not TRUNCATE: the api's login may only change rows.
    for (const table of [
      progress,
      courseEnrollments,
      lessons,
      courseModules,
      courses,
      sectionTopics,
      topicPrerequisites,
      topics,
      categories,
      sections,
      videos,
      channels,
      ingestRuns,
    ]) {
      await tx.delete(table);
    }

    const [channel] = await tx
      .insert(channels)
      .values({ externalId: "UCsample-asklogai", handle: "@asklogai", title: "asklog" })
      .returning({ id: channels.id });

    const [k3sStream, agentsStream, poolingVideo, withdrawnVideo] = await tx
      .insert(videos)
      .values([
        {
          channelId: channel!.id,
          externalId: "sample00001",
          kind: "live",
          title: "Deploying a Next.js app to k3s with Argo CD",
          description: "Live: a single-node k3s cluster, Argo CD and Let's Encrypt.",
          publishedAt: new Date("2026-11-02T16:00:00Z"),
          durationSeconds: 4 * 3600 + 12 * 60 + 5,
          thumbnailUrl: "https://i.ytimg.com/vi/sample00001/hqdefault.jpg",
          viewCount: 1840,
          ...available,
        },
        {
          channelId: channel!.id,
          externalId: "sample00002",
          kind: "live",
          title: "Vibe coding an app like a senior engineer (Claude and Codex)",
          description: "Live: building with coding agents.",
          publishedAt: new Date("2026-11-16T16:00:00Z"),
          durationSeconds: 8 * 3600 + 21 * 60 + 23,
          thumbnailUrl: "https://i.ytimg.com/vi/sample00002/hqdefault.jpg",
          viewCount: 3120,
          ...available,
        },
        {
          channelId: channel!.id,
          externalId: "sample00003",
          kind: "upload",
          title: "Serverless runs Postgres out of connections. The fix",
          description: "0:00 The problem\n2:10 Why serverless opens so many\n6:45 PgBouncer",
          publishedAt: new Date("2026-11-20T10:00:00Z"),
          durationSeconds: 14 * 60 + 2,
          thumbnailUrl: "https://i.ytimg.com/vi/sample00003/hqdefault.jpg",
          viewCount: 920,
          chapters: [
            { title: "The problem", startSeconds: 0, endSeconds: 130 },
            { title: "Why serverless opens so many", startSeconds: 130, endSeconds: 405 },
            { title: "PgBouncer", startSeconds: 405, endSeconds: 14 * 60 + 2 },
          ],
          ...available,
        },
        {
          channelId: channel!.id,
          externalId: "sample00004",
          kind: "upload",
          title: "Postgres connection limits, explained",
          publishedAt: new Date("2026-10-01T10:00:00Z"),
          durationSeconds: 9 * 60,
          privacyStatus: "private",
          embeddable: true,
          availability: "unavailable",
          unavailableReason: "removed",
          unavailableSince: new Date("2026-11-30T03:00:00Z"),
          // A course uses it, so the admin is asked to look.
          flaggedAt: new Date("2026-11-30T03:00:00Z"),
        },
      ])
      .returning({ id: videos.id });

    const [installK3s, argoSync, tooManyClients] = await tx
      .insert(sections)
      .values([
        {
          videoId: k3sStream!.id,
          startSeconds: 15 * 60,
          endSeconds: 32 * 60,
          title: "Installing k3s on an arm64 server",
          summary: "One-line k3s install, kubeconfig for your user, and the first checks.",
          level: "beginner",
          transcriptText: "so k3s is a whole kubernetes in one binary, we install it with the script and pin the version",
          source: "agent",
          status: "approved",
        },
        {
          videoId: k3sStream!.id,
          startSeconds: 72 * 60 + 40,
          endSeconds: 88 * 60,
          title: "Argo CD sync: pulling the deploy branch",
          summary: "Pointing an Argo CD Application at a deploy branch and watching it sync.",
          level: "intermediate",
          transcriptText: "argo cd watches the deploy branch, prune and self heal mean anything changed by hand is put back",
          source: "agent",
          status: "approved",
          isPick: true,
        },
        {
          videoId: agentsStream!.id,
          startSeconds: 2 * 3600 + 14 * 60 + 30,
          endSeconds: 2 * 3600 + 23 * 60 + 10,
          title: '"Too many clients" under a load test',
          summary: "A load test exhausts Postgres connections; reading the error and the pool settings.",
          level: "intermediate",
          transcriptText: "and there it is, too many clients already, every serverless function opens its own postgres connection",
          source: "chapter",
          status: "approved",
        },
        {
          videoId: agentsStream!.id,
          startSeconds: 3 * 3600,
          endSeconds: 3 * 3600 + 18 * 60,
          title: "Letting Claude and Codex review each other",
          level: "advanced",
          transcriptText: "one agent writes the pull request and the other reviews it line by line",
          source: "agent",
          status: "proposed",
          proposedBy: "claude",
          proposedAt: new Date("2026-11-17T09:00:00Z"),
        },
      ])
      .returning({ id: sections.id });

    const [devops, databases] = await tx
      .insert(categories)
      .values([
        { slug: "devops", name: "DevOps", position: 1 },
        { slug: "databases", name: "Databases", position: 2 },
      ])
      .returning({ id: categories.id });

    const topicRows = await tx
      .insert(topics)
      .values([
        { slug: "kubernetes", name: "Kubernetes", categoryId: devops!.id, status: "approved" },
        {
          slug: "k3s",
          name: "k3s",
          description: "Lightweight Kubernetes for small servers and ARM.",
          categoryId: devops!.id,
          aliases: ["k3s cluster"],
          status: "approved",
        },
        {
          slug: "argo-cd",
          name: "Argo CD",
          description: "GitOps: the cluster follows what git says.",
          categoryId: devops!.id,
          aliases: ["argocd", "gitops"],
          status: "approved",
        },
        {
          slug: "postgres-connections",
          name: "Postgres connections",
          description: "Connection limits, pooling and PgBouncer.",
          categoryId: databases!.id,
          aliases: ["connection pooling", "pgbouncer"],
          status: "approved",
        },
        {
          slug: "code-review-agents",
          name: "Code review with agents",
          status: "proposed",
          proposedBy: "codex",
          proposedAt: new Date("2026-11-17T09:00:00Z"),
          sourceRun: "sample-enrichment-run",
        },
      ])
      .returning({ id: topics.id, slug: topics.slug });
    const topic = (slug: string) => topicRows.find((t) => t.slug === slug)!.id;

    await tx
      .update(topics)
      .set({ parentId: topic("kubernetes") })
      .where(inArray(topics.slug, ["k3s", "argo-cd"]));
    await tx.insert(topicPrerequisites).values({ topicId: topic("argo-cd"), prerequisiteId: topic("k3s") });
    await tx.insert(sectionTopics).values([
      { sectionId: installK3s!.id, topicId: topic("k3s"), status: "approved", ladderPosition: 1 },
      { sectionId: installK3s!.id, topicId: topic("kubernetes"), status: "approved", ladderPosition: 1 },
      { sectionId: argoSync!.id, topicId: topic("argo-cd"), status: "approved", ladderPosition: 1 },
      { sectionId: argoSync!.id, topicId: topic("kubernetes"), status: "approved", ladderPosition: 2 },
      { sectionId: tooManyClients!.id, topicId: topic("postgres-connections"), status: "approved", ladderPosition: 1 },
    ]);

    const [course] = await tx
      .insert(courses)
      .values({
        slug: "ship-to-k3s",
        title: "Ship a web app to your own k3s server",
        goal: "Go from an empty server to a deployed app with a database, synced by Argo CD.",
        level: "beginner",
        status: "published",
        publishedAt: new Date("2026-11-25T10:00:00Z"),
      })
      .returning({ id: courses.id });
    const [cluster, database] = await tx
      .insert(courseModules)
      .values([
        { courseId: course!.id, position: 1, title: "The cluster" },
        { courseId: course!.id, position: 2, title: "The database" },
      ])
      .returning({ id: courseModules.id });
    await tx.insert(lessons).values([
      { moduleId: cluster!.id, position: 1, kind: "section", sectionId: installK3s!.id },
      { moduleId: cluster!.id, position: 2, kind: "section", sectionId: argoSync!.id },
      { moduleId: database!.id, position: 1, kind: "section", sectionId: tooManyClients!.id },
      { moduleId: database!.id, position: 2, kind: "video", videoId: poolingVideo!.id },
      // Its video went private: shows as an unavailable lesson.
      { moduleId: database!.id, position: 3, kind: "video", videoId: withdrawnVideo!.id },
    ]);

    await tx.insert(ingestRuns).values({
      kind: "sync",
      trigger: "nightly",
      status: "succeeded",
      startedAt: new Date("2026-12-01T02:00:00Z"),
      finishedAt: new Date("2026-12-01T02:01:10Z"),
      counts: { seen: 4, added: 4, withdrawn: 1 },
    });
  });
}
