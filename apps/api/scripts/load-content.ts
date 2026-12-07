/**
 * `pnpm load-content <folder> [--check]`: imports every stream content file
 * (`*.json`, @asklog-lms/contracts `streamContentSchema`) in a folder into the
 * catalog (src/content/load.ts), as the api's login. Every file is checked
 * first; if any is invalid, nothing is written. `--check` stops after that.
 * Loading then checks each video's playback: listed publicly by the channel
 * (its public Live and Videos tabs, members-only videos left out) and
 * embeddable by oEmbed. Only such a video is published.
 *
 * The channel the files come from, from the environment (the repository
 * names no channel):
 *
 * - YOUTUBE_CHANNEL_ID: its YouTube id ("UC..."), required to load.
 * - YOUTUBE_CHANNEL_TITLE: its name, required to load.
 * - YOUTUBE_CHANNEL_HANDLE: its handle ("@..."), optional.
 *
 * It connects as the api does (src/db/client.ts): DATABASE_URL, the PG*
 * variables, or else the local database.
 *
 * Messages name a file and a field, never what the file holds: the files are
 * kept out of the repository and may be private.
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { streamContentSchema, type StreamContent } from "@asklog-lms/contracts";
import { emptyCounts, loadStreamContent, type ContentChannel, type PlaybackCheck } from "../src/content/load.js";
import { closeDb, db } from "../src/db/client.js";
import { YouTubeFeed, type EmbedStatus } from "../src/ingest/youtube/feed.js";
import { channelListing } from "../src/ingest/youtube/listing.js";

export interface LoadContentDeps {
  env?: NodeJS.ProcessEnv;
  /** oEmbed's word on a video; replaced in tests. */
  embedStatus?: (videoId: string) => Promise<EmbedStatus>;
  /** The channel's publicly listed video ids; replaced in tests. */
  listing?: (channelId: string) => Promise<Set<string>>;
}

export async function main(argv: string[], deps: LoadContentDeps = {}): Promise<number> {
  const check = argv.includes("--check");
  const folders = argv.filter((arg) => arg !== "--check");
  if (folders.length !== 1 || folders[0]!.startsWith("-")) {
    console.error("usage: load-content <folder> [--check]");
    return 64;
  }
  const folder = folders[0]!;

  const names = (await readdir(folder)).filter((name) => name.endsWith(".json")).sort();
  const files: { name: string; content: StreamContent }[] = [];
  const problems: string[] = [];
  for (const name of names) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(await readFile(join(folder, name), "utf8"));
    } catch {
      // The parser's message quotes the file around the error.
      problems.push(`${name}: not valid JSON`);
      continue;
    }
    const result = streamContentSchema.safeParse(parsed);
    if (result.success) files.push({ name, content: result.data });
    else for (const issue of result.error.issues) problems.push(`${name}: ${issue.path.join(".") || "(file)"}: ${issue.message}`);
  }
  const ids = new Map<string, string[]>();
  for (const { name, content } of files) ids.set(content.video.externalId, [...(ids.get(content.video.externalId) ?? []), name]);
  for (const [id, sharing] of ids) if (sharing.length > 1) problems.push(`${sharing.join(", ")}: all for video ${id}`);

  if (problems.length > 0) {
    console.error(`${problems.length} problem(s) in ${folder}; nothing was loaded.\n${problems.join("\n")}`);
    return 1;
  }
  const sectionCount = files.reduce((sum, { content }) => sum + content.sections.length, 0);
  console.log(`${files.length} file(s), ${sectionCount} section(s): valid.`);
  if (check) return 0;

  const channel = contentChannel(deps.env ?? process.env);
  if (typeof channel === "string") {
    console.error(channel);
    return 64;
  }
  const feed = new YouTubeFeed();
  const embedStatus = deps.embedStatus ?? ((id: string) => feed.embedStatus(id));
  let listed: Set<string>;
  try {
    listed = await (deps.listing ?? channelListing)(channel.externalId);
  } catch (error) {
    console.error(`Could not read the channel's public listing, so nothing was loaded: ${rootMessage(error)}`);
    return 1;
  }

  const counts = emptyCounts();
  try {
    for (const { name, content } of files) {
      try {
        const embed = await embedStatus(content.video.externalId);
        const check: PlaybackCheck = embed !== "embeddable" ? embed : listed.has(content.video.externalId) ? "public" : "unlisted";
        await loadStreamContent(db(), content, counts, { channel, check });
      } catch (error) {
        // Each file loads in its own transaction: those before it stay loaded.
        console.error(`${name}: not loaded: ${rootMessage(error)}. Files before it are loaded; loading again is safe.`);
        return 1;
      }
    }
  } finally {
    await closeDb();
  }
  console.log(JSON.stringify(counts, null, 2));
  return 0;
}

function contentChannel(env: NodeJS.ProcessEnv): ContentChannel | string {
  const externalId = env.YOUTUBE_CHANNEL_ID?.trim() ?? "";
  const title = env.YOUTUBE_CHANNEL_TITLE?.trim() ?? "";
  const handle = env.YOUTUBE_CHANNEL_HANDLE?.trim() || null;
  if (!/^UC[A-Za-z0-9_-]{22}$/.test(externalId)) return "Set YOUTUBE_CHANNEL_ID to the channel's YouTube id (UC...).";
  if (!title) return "Set YOUTUBE_CHANNEL_TITLE to the channel's name.";
  if (handle !== null && !/^@[A-Za-z0-9._-]+$/.test(handle)) return "YOUTUBE_CHANNEL_HANDLE must look like @name.";
  return { externalId, title, handle };
}

/**
 * The root cause's message. A failed query's own message lists its
 * parameters, which are the file's text; its cause, the database's error,
 * does not.
 */
function rootMessage(error: unknown): string {
  let root = error;
  while (root instanceof Error && root.cause instanceof Error) root = root.cause;
  return root instanceof Error ? root.message || root.name : "unknown error";
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await main(process.argv.slice(2));
