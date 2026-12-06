import { XMLParser } from "fast-xml-parser";

/** A video as the channel's public RSS feed lists it. */
export interface FeedVideo {
  id: string;
  channelId: string;
  title: string;
  description: string;
  publishedAt: Date;
  thumbnailUrl: string | null;
}

/** What oEmbed says about playing a video in our embed. */
export type EmbedStatus = "embeddable" | "not_embeddable" | "removed";

const FEED_URL = "https://www.youtube.com/feeds/videos.xml";
const OEMBED_URL = "https://www.youtube.com/oembed";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  // Keep every value a string: a video id such as "1234567e890" must not
  // become a number.
  parseTagValue: false,
  isArray: (name) => name === "entry",
});

/**
 * The key-free way to see a channel: its RSS feed and oEmbed. It is a first
 * pass only. The feed lists just the newest 15 videos, without duration or
 * live/upload kind, and oEmbed tells only whether a video can be embedded.
 * The YouTube Data API (`YouTubeClient`) replaces it once a key is set.
 */
export class YouTubeFeed {
  readonly #fetch: typeof fetch;

  constructor(options: { fetch?: typeof fetch } = {}) {
    this.#fetch = options.fetch ?? fetch;
  }

  /** The channel's title and newest videos (up to 15), newest first. */
  async getChannel(channelId: string): Promise<Feed> {
    const response = await this.#fetch(`${FEED_URL}?${new URLSearchParams({ channel_id: channelId })}`);
    if (!response.ok) throw new Error(`YouTube feed for ${channelId}: ${response.status}`);
    return parseFeed(await response.text());
  }

  /**
   * Whether a video can play in an embed, from oEmbed's status code: 200 when
   * it can, 401 when the owner turned embedding off, 403 when it is private,
   * 400 or 404 when it does not exist.
   */
  async embedStatus(videoId: string): Promise<EmbedStatus> {
    const params = new URLSearchParams({ format: "json", url: `https://www.youtube.com/watch?v=${videoId}` });
    const response = await this.#fetch(`${OEMBED_URL}?${params}`);
    switch (response.status) {
      case 200:
        return "embeddable";
      case 401:
        return "not_embeddable";
      case 400:
      case 403:
      case 404:
        return "removed";
      default:
        throw new Error(`YouTube oEmbed for ${videoId}: ${response.status}`);
    }
  }
}

export interface Feed {
  title: string;
  videos: FeedVideo[];
}

export function parseFeed(xml: string): Feed {
  const document = parser.parse(xml) as { feed?: { title?: string; entry?: FeedEntry[] } };
  const videos = (document.feed?.entry ?? []).map((entry) => ({
    id: entry["yt:videoId"],
    channelId: entry["yt:channelId"],
    title: entry.title,
    description: entry["media:group"]?.["media:description"] ?? "",
    publishedAt: new Date(entry.published),
    thumbnailUrl: entry["media:group"]?.["media:thumbnail"]?.["@_url"] ?? null,
  }));
  return { title: document.feed?.title ?? "", videos };
}

interface FeedEntry {
  "yt:videoId": string;
  "yt:channelId": string;
  title: string;
  published: string;
  "media:group"?: {
    "media:description"?: string;
    "media:thumbnail"?: { "@_url"?: string };
  };
}
