import Link from "next/link";
import { formatDate, formatRange, formatTimecode } from "@asklog-lms/design";
import type { Quote as QuoteData, Section } from "@/lib/types";
import { Button, ButtonTime } from "./Button";
import { Chip } from "./Chip";
import { Level } from "./Level";
import { PickBadge } from "./Tag";
import { Quote } from "./Quote";
import { SpanRibbon } from "./Ribbon";
import { VideoThumb } from "./VideoThumb";
import styles from "./SectionCard.module.css";

interface SectionCardProps {
  section: Section;
  quote?: QuoteData;
  /** Where "Play from" goes: the section player. */
  href: string;
  /** Where "Whole stream" goes. */
  streamHref: string;
  topicHref: (slug: string) => string;
  pickLabel?: string;
}

/**
 * The search result: a section of a stream, never the whole stream. Thumbnail
 * with the section length, title, stream and date, level, the matched line,
 * the ribbon, Play from, topics and a link to the whole stream.
 */
export function SectionCard({ section, quote, href, streamHref, topicHref, pickLabel }: SectionCardProps) {
  const { video } = section;
  const length = formatTimecode(section.endSeconds - section.startSeconds);
  return (
    <article className={styles.card}>
      <Link href={href} className={styles.thumbLink} tabIndex={-1} aria-hidden="true">
        <VideoThumb youtubeId={video.externalId} badge={length} />
      </Link>
      <div className={styles.body}>
        {section.isPick && <PickBadge suffix={pickLabel} />}
        <h3 className={`${styles.title} t-h3`}>
          <Link href={href}>{section.title}</Link>
        </h3>
        <p className={styles.meta}>
          <span className={styles.stream}>{streamName(video.title)}</span>
          <span className="t-mono c-3">{formatDate(video.publishedAt)}</span>
          <Level level={section.level} />
        </p>
        {quote && <Quote quote={quote} />}
        <SpanRibbon duration={video.durationSeconds} start={section.startSeconds} end={section.endSeconds} />
        <div className={styles.actions}>
          <Button href={href} variant="amber" icon="play" className={styles.play}>
            Play from <ButtonTime>{formatTimecode(section.startSeconds)}</ButtonTime>
          </Button>
          <span className={`${styles.range} t-mono`}>
            <span className="sr-only">Section runs </span>
            {formatRange(section.startSeconds, section.endSeconds)}
          </span>
          {section.topics.length > 0 && (
            <ul className={styles.topics} aria-label="Topics">
              {section.topics.map((t) => (
                <li key={t.slug}>
                  <Chip href={topicHref(t.slug)} size="sm">
                    {t.name}
                  </Chip>
                </li>
              ))}
            </ul>
          )}
          <Link href={streamHref} className={`${styles.whole} link hit`}>
            Whole stream
          </Link>
        </div>
      </div>
    </article>
  );
}

/**
 * Stream titles repeat with the models in a suffix ("... | Opus 5.5 🔴 LIVE");
 * cards show the name before the bar and let the date tell streams apart.
 */
export function streamName(title: string): string {
  return (title.split(" | ")[0] ?? title).trim();
}
