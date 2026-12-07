/**
 * The videos a channel lists publicly: what its public Live and Videos tabs
 * show to anyone, read from the pages themselves and their "show more"
 * continuations. It is evidence that a video is public and the channel's own:
 * oEmbed answers the same for unlisted videos, and the RSS feed lists only
 * the newest 15. Members-only videos are listed with a badge; they are left
 * out. The YouTube Data API is never used (vision.md).
 *
 * Anything but the channel's own pages in the shape expected is an error,
 * never a short listing: a missing video must not read as an unlisted one.
 */

const CHANNEL_URL = "https://www.youtube.com/channel";
const BROWSE_URL = "https://www.youtube.com/youtubei/v1/browse";
/** The tabs that list a channel's videos: live archives, and uploads. */
const TABS = ["streams", "videos"] as const;
/** A stop for a continuation loop gone wrong; a page holds 30 videos. */
const MAX_PAGES = 200;
const REQUEST_TIMEOUT_MS = 15_000;

export interface ChannelListingOptions {
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/** The ids of the videos `channelId` lists publicly, members-only ones left out. */
export async function channelListing(channelId: string, options: ChannelListingOptions = {}): Promise<Set<string>> {
  const get = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const ids = new Set<string>();

  for (const tab of TABS) {
    const url = `${CHANNEL_URL}/${channelId}/${tab}`;
    const response = await get(url, { headers: { "Accept-Language": "en" }, signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) throw new Error(`YouTube channel page ${tab}: ${response.status}`);
    const page = parsePage(await response.text(), tab);
    if (page.channelId !== channelId) throw new Error(`YouTube channel page ${tab} is the page of ${page.channelId}`);
    // A channel without this tab shows another one instead.
    if (!page.tab) continue;

    let items = collect(page.tab);
    for (let pages = 1; ; pages++) {
      for (const video of items.videos) if (!video.membersOnly) ids.add(video.id);
      if (!items.continuation) break;
      if (pages >= MAX_PAGES) throw new Error(`YouTube channel page ${tab}: more than ${MAX_PAGES} pages`);
      const more = await get(BROWSE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept-Language": "en" },
        body: JSON.stringify({
          context: { client: { clientName: "WEB", clientVersion: page.clientVersion, hl: "en" } },
          continuation: items.continuation,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!more.ok) throw new Error(`YouTube channel page ${tab}, page ${pages + 1}: ${more.status}`);
      const body = (await more.json()) as { onResponseReceivedActions?: unknown };
      if (!Array.isArray(body.onResponseReceivedActions)) throw new Error(`YouTube channel page ${tab}, page ${pages + 1}: not a continuation`);
      items = collect(body.onResponseReceivedActions);
    }
  }
  return ids;
}

interface Page {
  channelId: string;
  clientVersion: string;
  /** The selected tab's content, or null when the channel has no such tab. */
  tab: unknown;
}

/** The channel and the listing tab of a channel page. Throws for any other page. */
export function parsePage(html: string, tab: string): Page {
  const data = /var ytInitialData = (\{.*?\});<\/script>/s.exec(html)?.[1];
  const clientVersion = /"INNERTUBE_CLIENT_VERSION":"([^"]+)"/.exec(html)?.[1];
  if (!data || !clientVersion) throw new Error(`YouTube channel page ${tab} is not a channel page`);
  let initial: InitialData;
  try {
    initial = JSON.parse(data) as InitialData;
  } catch {
    throw new Error(`YouTube channel page ${tab} is not a channel page`);
  }
  const channelId = initial.metadata?.channelMetadataRenderer?.externalId;
  const tabs = initial.contents?.twoColumnBrowseResultsRenderer?.tabs;
  if (typeof channelId !== "string" || !Array.isArray(tabs)) throw new Error(`YouTube channel page ${tab} is not a channel page`);
  const selected = tabs.map((t) => t.tabRenderer).find((t) => t?.selected);
  const path = selected?.endpoint?.commandMetadata?.webCommandMetadata?.url ?? "";
  return { channelId, clientVersion, tab: path.endsWith(`/${tab}`) ? (selected?.content ?? null) : null };
}

interface Items {
  videos: { id: string; membersOnly: boolean }[];
  continuation: string | null;
}

/** The videos in a listing, and the token for the next page when there is one. */
function collect(node: unknown): Items {
  const items: Items = { videos: [], continuation: null };
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) walk(item);
      return;
    }
    if (!value || typeof value !== "object") return;
    const object = value as Record<string, unknown>;
    const lockup = object.lockupViewModel as { contentId?: unknown; contentType?: unknown } | undefined;
    if (lockup) {
      if (lockup.contentType === "LOCKUP_CONTENT_TYPE_VIDEO" && typeof lockup.contentId === "string") {
        items.videos.push({ id: lockup.contentId, membersOnly: isMembersOnly(lockup) });
      }
      return;
    }
    const next = object.continuationItemRenderer as
      | { continuationEndpoint?: { continuationCommand?: { token?: unknown } } }
      | undefined;
    if (next) {
      const token = next.continuationEndpoint?.continuationCommand?.token;
      if (typeof token === "string") items.continuation = token;
      return;
    }
    for (const child of Object.values(object)) walk(child);
  };
  walk(node);
  return items;
}

function isMembersOnly(lockup: unknown): boolean {
  const text = JSON.stringify(lockup);
  return text.includes("MEMBERS_ONLY") || /"Members only"/i.test(text);
}

// The parts of ytInitialData that are read above.
interface InitialData {
  metadata?: { channelMetadataRenderer?: { externalId?: unknown } };
  contents?: {
    twoColumnBrowseResultsRenderer?: {
      tabs?: {
        tabRenderer?: {
          selected?: boolean;
          content?: unknown;
          endpoint?: { commandMetadata?: { webCommandMetadata?: { url?: string } } };
        };
      }[];
    };
  };
}
