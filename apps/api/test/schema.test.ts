import { eq, isNotNull, sql } from "drizzle-orm";
import postgres from "postgres";
import { describe, expect, it } from "vitest";
import { seed } from "../scripts/sample-data.js";
import { db } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrate.js";
import { courseModules, courses, ingestRuns, lessons, progress, sections, topics, users, videos } from "../src/db/schema.js";
import { admin, testDatabaseUrl, useTestDatabase } from "./helpers/database.js";

const database = useTestDatabase();

/** Runs `work` on a connection of its own, as `login`, optionally switched to `role`. */
async function as<T>(
  login: "asklog" | "asklog_migrator",
  work: (sql: postgres.Sql) => Promise<T>,
  role?: string,
): Promise<T> {
  const sql = postgres(testDatabaseUrl(database.name, login), {
    max: 1,
    onnotice: () => undefined,
    ...(role ? { connection: { role } } : {}),
  });
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

describe("migrations", () => {
  it("leave every table to the schema owner", async () => {
    const owners = await admin(
      (sql) => sql`select distinct tableowner as owner from pg_tables where schemaname in ('public', 'migrations')`,
      database.name,
    );
    expect(owners.map((r) => r.owner)).toEqual(["asklog_owner"]);
  });

  it("apply nothing the second time", async () => {
    const count = () =>
      admin((sql) => sql`select count(*)::int as n from migrations.__drizzle_migrations`, database.name);
    const before = await count();
    await runMigrations(testDatabaseUrl(database.name, "asklog_migrator"), { role: "asklog_owner" });
    expect(await count()).toEqual(before);
  });

  it("refuse a login that may not switch to the owner", async () => {
    await expect(
      runMigrations(testDatabaseUrl(database.name, "asklog"), { role: "asklog_owner" }),
    ).rejects.toThrow(/permission denied to set role "asklog_owner"/);
  });

  it("cannot change the schema without switching to the owner", async () => {
    await expect(as("asklog_migrator", (sql) => sql`create table public.stray (id int)`)).rejects.toThrow(
      /permission denied for schema public/,
    );
  });
});

describe("the api's login", () => {
  it("cannot change the schema", async () => {
    await expect(as("asklog", (sql) => sql`create table stray (id int)`)).rejects.toThrow(/permission denied/);
    await expect(as("asklog", (sql) => sql`alter table videos add column stray int`)).rejects.toThrow(/must be owner/);
  });

  it("cannot see the migration history", async () => {
    await expect(as("asklog", (sql) => sql`select * from migrations.__drizzle_migrations`)).rejects.toThrow(
      /permission denied for schema migrations/,
    );
  });
});

/** Expects a statement to fail on a constraint; drizzle wraps the database's error as its `cause`. */
async function violates(statement: PromiseLike<unknown>, constraint: RegExp): Promise<void> {
  const error = await Promise.resolve(statement).then(
    () => undefined,
    (error: unknown) => error,
  );
  expect(error, "the statement succeeded").toBeInstanceOf(Error);
  expect(String((error as Error).cause)).toMatch(constraint);
}

describe("the schema", () => {
  it("takes the sample data, twice", async () => {
    await seed(db());
    // Seeding again replaces the rows instead of failing on duplicates.
    await seed(db());
    const [{ n }] = (await db().select({ n: sql<number>`count(*)::int` }).from(lessons)) as [{ n: number }];
    expect(n).toBe(5);
  });

  it("ranks a section by its title, and finds one by its transcript", async () => {
    const search = (query: string) =>
      db()
        .select({ title: sections.title })
        .from(sections)
        .where(sql`${sections.searchVector} @@ websearch_to_tsquery('english', ${query})`)
        .orderBy(sql`ts_rank(${sections.searchVector}, websearch_to_tsquery('english', ${query})) desc`);
    expect(await search("argo cd sync")).toEqual([{ title: "Argo CD sync: pulling the deploy branch" }]);
    expect(await search("too many clients")).toEqual([{ title: '"Too many clients" under a load test' }]);
  });

  it("keeps a section's search entry current when its transcript changes", async () => {
    const [section] = await db()
      .update(sections)
      .set({ transcriptText: "now we talk about traefik ingress" })
      .where(eq(sections.title, "Installing k3s on an arm64 server"))
      .returning({ id: sections.id });
    const found = await db()
      .select({ id: sections.id })
      .from(sections)
      .where(sql`${sections.searchVector} @@ websearch_to_tsquery('english', 'traefik')`);
    expect(found).toEqual([{ id: section!.id }]);
  });

  it("finds a video by its title or description", async () => {
    const found = await db()
      .select({ title: videos.title })
      .from(videos)
      .where(sql`${videos.searchVector} @@ websearch_to_tsquery('english', 'pgbouncer')`);
    expect(found).toEqual([{ title: "Serverless runs Postgres out of connections. The fix" }]);
  });

  it("rejects a lesson that does not match its kind", async () => {
    const [module] = await db().select({ id: courseModules.id }).from(courseModules).limit(1);
    const [video] = await db().select({ id: videos.id }).from(videos).limit(1);
    const [section] = await db().select({ id: sections.id }).from(sections).limit(1);
    const lesson = { moduleId: module!.id, position: 99 };
    await violates(db().insert(lessons).values({ ...lesson, kind: "section", videoId: video!.id }), /lessons_target_check/);
    await violates(db().insert(lessons).values({ ...lesson, kind: "video", videoId: video!.id, sectionId: section!.id }), /lessons_target_check/);
  });

  it("keeps a section while a lesson points at it", async () => {
    const [lesson] = await db().select({ sectionId: lessons.sectionId }).from(lessons).where(isNotNull(lessons.sectionId));
    await violates(db().delete(sections).where(eq(sections.id, lesson!.sectionId!)), /foreign key/);
  });

  it("takes a section with no end, which plays to the end of its video", async () => {
    const [video] = await db().select({ id: videos.id }).from(videos).limit(1);
    await db().insert(sections).values({ videoId: video!.id, startSeconds: 4 * 3600, title: "Last chapter", source: "chapter" });
  });

  it("rejects a section that ends before it starts", async () => {
    const [video] = await db().select({ id: videos.id }).from(videos).limit(1);
    await violates(db().insert(sections).values({ videoId: video!.id, startSeconds: 600, endSeconds: 60, title: "Backwards", source: "manual" }), /sections_span_check/);
  });

  it("rejects an available video with half an unavailability, no length, or half a confirmation", async () => {
    const video = eq(videos.externalId, "sample00001");
    await violates(db().update(videos).set({ unavailableReason: "removed" }).where(video), /videos_unavailable_check/);
    await violates(db().update(videos).set({ unavailableSince: new Date() }).where(video), /videos_unavailable_check/);
    await violates(db().update(videos).set({ durationSeconds: null }).where(video), /videos_available_duration_check/);
    await violates(db().update(videos).set({ playbackConfirmedBy: null }).where(video), /videos_playback_confirmed_check/);
  });

  it("keeps one live topic per name, ignoring case, but lets a rejected name come back", async () => {
    await violates(db().insert(topics).values({ slug: "kubernetes-2", name: "KUBERNETES" }), /topics_live_name_idx/);
    await db().insert(topics).values({ slug: "old-name", name: "Old name", status: "rejected" });
    await db().insert(topics).values({ slug: "old-name-again", name: "old name" });
  });

  it("requires an unavailable video to say why and since when", async () => {
    await violates(db().update(videos).set({ availability: "unavailable" }).where(eq(videos.externalId, "sample00001")), /videos_unavailable_check/);
  });

  it("takes a video whose kind the source does not say", async () => {
    const [channel] = await db().select({ channelId: videos.channelId }).from(videos).limit(1);
    await db().insert(videos).values({
      channelId: channel!.channelId,
      externalId: "sample-rss01",
      title: "From the feed",
      privacyStatus: "public",
      embeddable: true,
      availability: "unavailable",
      unavailableReason: "not_ready",
      unavailableSince: new Date(),
    });
  });

  it("lets only one ingest run run at a time", async () => {
    const run = { kind: "sync", trigger: "manual" } as const;
    await db().insert(ingestRuns).values(run);
    await violates(db().insert(ingestRuns).values(run), /ingest_runs_one_running_idx/);
    await db().update(ingestRuns).set({ status: "failed", finishedAt: new Date() }).where(eq(ingestRuns.status, "running"));
    await db().insert(ingestRuns).values(run);
  });

  it("requires a published course to have a publish date", async () => {
    await violates(db().insert(courses).values({ slug: "half-published", title: "Half published", status: "published" }), /courses_published_check/);
  });

  it("records progress once per user and section, and forgets it with the account", async () => {
    await db().insert(users).values({ id: "user-1", name: "Learner", email: "learner@example.com" });
    const [section] = await db().select({ id: sections.id }).from(sections).limit(1);
    const done = { userId: "user-1", sectionId: section!.id, completedAt: new Date() };
    await db().insert(progress).values(done);
    await violates(db().insert(progress).values(done), /progress_user_section_idx/);
    await db().delete(users).where(eq(users.id, "user-1"));
    expect(await db().select().from(progress)).toEqual([]);
  });
});
