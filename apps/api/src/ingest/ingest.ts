import { parseChapters, type ParsedChapter } from "./chapters.js";
import { availability, type Availability, type UnavailableReason } from "./eligibility.js";
import type { YouTubeClient, YouTubeVideo } from "./youtube/client.js";
import type { EmbedStatus, YouTubeFeed } from "./youtube/feed.js";

/**
 * - `sync`: find the channel's videos and bring them up to date.
 * - `reconcile`: the same, then recheck every video already stored that the
 *   channel listing did not return (made private, deleted, or a course video
 *   from elsewhere), so lessons that can no longer play are flagged.
 */
export type IngestKind = "sync" | "reconcile";
export type IngestTrigger = "manual" | "nightly";

/** What we know about a video. `null` means "unknown": keep what is stored. */
export interface VideoSnapshot {
  externalId: string;
  title: string;
  description: string;
  publishedAt: Date;
  durationSeconds: number | null;
  thumbnailUrl: string | null;
  kind: "live" | "upload" | null;
  availability: Availability;
}

export interface IngestCounts {
  /** Videos checked against YouTube. */
  checked: number;
  available: number;
  unavailable: number;
  /** Chapter sections written. */
  sections: number;
}

/**
 * Where ingestion keeps what it finds. Implemented over Postgres; every call
 * is idempotent, so a run can be repeated or resumed after a failure.
 */
export interface IngestStore {
  upsertChannel(channel: { externalId: string; handle: string | null; title: string }): Promise<void>;
  /** Every stored video of the channel, and every video a course references. */
  knownVideoIds(channelExternalId: string): Promise<string[]>;
  /**
   * Inserts or updates a video, stamping it as seen at `at`. Leaves the
   * streamer's own fields (exclusion, playback confirmation) alone, and
   * `null` fields as stored. A video that stops being available loses its
   * confirmation, so it is held again if it comes back.
   */
  saveVideo(channelExternalId: string, video: VideoSnapshot, at: Date): Promise<void>;
  /** Flags a stored video unavailable; does nothing for a video not stored. */
  markUnavailable(videoExternalId: string, reason: UnavailableReason, at: Date): Promise<void>;
  /**
   * Makes the video's chapter sections match `chapters`, keyed by start time.
   * A last chapter without an end gets the video's stored length when that
   * is known, and otherwise stays open (it plays to the video's end).
   * Sections the streamer approved or edited are kept.
   */
  saveChapterSections(videoExternalId: string, chapters: ParsedChapter[]): Promise<void>;
  /** Records a new run as running; refuses if another run is still running. */
  startRun(run: { kind: IngestKind; trigger: IngestTrigger; triggeredBy: string | null }): Promise<string>;
  finishRun(runId: string, outcome: { counts: IngestCounts; error: string | null }): Promise<void>;
}

export interface IngestContext {
  store: IngestStore;
  /** The YouTube channel id ("UC..."). */
  channelId: string;
  /** The Data API client, when a key is set; otherwise the RSS feed is used. */
  youtube: YouTubeClient | null;
  feed: YouTubeFeed;
  now?: () => Date;
}

export interface IngestRequest {
  kind: IngestKind;
  trigger: IngestTrigger;
  /** Who started a manual run (the admin's user id); null for the nightly job. */
  triggeredBy: string | null;
}

/**
 * Records a run and starts it in the background; returns its id at once.
 * The run's row says when it finished, with its counts or its error.
 */
export async function startIngestRun(context: IngestContext, request: IngestRequest): Promise<string> {
  const { runId, done } = await launch(context, request);
  // The outcome is in the run's row; the error was recorded there.
  done.catch(() => {});
  return runId;
}

/** Records a run, runs it and waits for it: for the nightly job and the CLI. */
export async function runIngest(
  context: IngestContext,
  request: IngestRequest,
): Promise<{ runId: string; counts: IngestCounts }> {
  const { runId, done } = await launch(context, request);
  return { runId, counts: await done };
}

async function launch(context: IngestContext, request: IngestRequest) {
  const runId = await context.store.startRun(request);
  const counts: IngestCounts = { checked: 0, available: 0, unavailable: 0, sections: 0 };
  const done = (async () => {
    try {
      await ingest(context, request.kind, counts);
    } catch (error) {
      await context.store.finishRun(runId, { counts, error: errorMessage(error) });
      throw error;
    }
    await context.store.finishRun(runId, { counts, error: null });
    return counts;
  })();
  return { runId, done };
}

async function ingest(context: IngestContext, kind: IngestKind, counts: IngestCounts): Promise<void> {
  if (context.youtube) await ingestFromApi(context, context.youtube, kind, counts);
  else await ingestFromFeed(context, kind, counts);
}

async function ingestFromApi(
  context: IngestContext,
  youtube: YouTubeClient,
  kind: IngestKind,
  counts: IngestCounts,
): Promise<void> {
  const { store, channelId } = context;
  const now = context.now ?? (() => new Date());

  const channel = await youtube.getChannel(channelId);
  await store.upsertChannel({ externalId: channel.id, handle: channel.handle, title: channel.title });

  const ids = new Set(await youtube.listPlaylistVideoIds(channel.uploadsPlaylistId));
  if (kind === "reconcile") for (const id of await store.knownVideoIds(channel.id)) ids.add(id);

  const found = new Map((await youtube.getVideos([...ids])).map((video) => [video.id, video]));
  for (const id of ids) {
    const video = found.get(id);
    let status = availability(video, channel.id);
    // The API's word on embedding, checked against the embed endpoint itself.
    if (status.available) status = fromEmbedStatus(await context.feed.embedStatus(id));
    counts.checked++;
    count(counts, status);
    if (!video) {
      await store.markUnavailable(id, "removed", now());
      continue;
    }
    await store.saveVideo(channel.id, snapshot(video, status), now());
    if (status.available) {
      const chapters = parseChapters(video.description, video.durationSeconds);
      await store.saveChapterSections(video.id, chapters);
      counts.sections += chapters.length;
    }
  }
}

/**
 * The key-free first pass: the feed's newest 15 videos, checked with oEmbed.
 * The feed gives no duration, so each video's last chapter section has no
 * end (it plays to the video's end) until a length is known.
 */
async function ingestFromFeed(context: IngestContext, kind: IngestKind, counts: IngestCounts): Promise<void> {
  const { store, channelId, feed } = context;
  const now = context.now ?? (() => new Date());

  const channel = await feed.getChannel(channelId);
  await store.upsertChannel({ externalId: channelId, handle: null, title: channel.title });

  const listed = new Set<string>();
  for (const video of channel.videos) {
    listed.add(video.id);
    const status =
      video.channelId === channelId
        ? fromEmbedStatus(await feed.embedStatus(video.id))
        : ({ available: false, reason: "other_channel" } as const);
    counts.checked++;
    count(counts, status);
    await store.saveVideo(
      channelId,
      {
        externalId: video.id,
        title: video.title,
        description: video.description,
        publishedAt: video.publishedAt,
        durationSeconds: null,
        thumbnailUrl: video.thumbnailUrl,
        kind: null,
        availability: status,
      },
      now(),
    );
    if (status.available) {
      const chapters = parseChapters(video.description, null);
      await store.saveChapterSections(video.id, chapters);
      counts.sections += chapters.length;
    }
  }

  if (kind !== "reconcile") return;
  for (const id of await store.knownVideoIds(channelId)) {
    if (listed.has(id)) continue;
    // oEmbed cannot tell public from unlisted, so a video it can still embed
    // keeps its stored state; only losses are recorded.
    const status = fromEmbedStatus(await feed.embedStatus(id));
    counts.checked++;
    count(counts, status);
    if (!status.available) await store.markUnavailable(id, status.reason, now());
  }
}

function snapshot(video: YouTubeVideo, status: Availability): VideoSnapshot {
  return {
    externalId: video.id,
    title: video.title,
    description: video.description,
    publishedAt: video.publishedAt,
    // 0 while a stream is scheduled or live: not known yet.
    durationSeconds: video.durationSeconds || null,
    thumbnailUrl: video.thumbnailUrl,
    kind: video.kind,
    availability: status,
  };
}

function fromEmbedStatus(status: EmbedStatus): Availability {
  return status === "embeddable" ? { available: true, confirmed: false } : { available: false, reason: status };
}

function count(counts: IngestCounts, status: Availability): void {
  if (status.available) counts.available++;
  else counts.unavailable++;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
