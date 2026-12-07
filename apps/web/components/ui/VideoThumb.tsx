import { thumbnailUrl } from "@asklog-lms/design";
import styles from "./VideoThumb.module.css";

interface VideoThumbProps {
  youtubeId: string;
  /** Mono badge in the corner: the length or the time range. */
  badge?: string;
  size?: "md" | "lg";
  faded?: boolean;
  className?: string;
  /** Empty for a decorative thumbnail next to its own title. */
  alt?: string;
}

/** The video's own YouTube thumbnail, 16:9, with a mono badge on a dark plate. */
export function VideoThumb({ youtubeId, badge, size = "lg", faded, className, alt = "" }: VideoThumbProps) {
  return (
    <div className={[styles.thumb, faded && styles.faded, className].filter(Boolean).join(" ")}>
      <img src={thumbnailUrl(youtubeId, size)} alt={alt} loading="lazy" decoding="async" />
      {badge && <span className={`${styles.badge} t-mono`}>{badge}</span>}
    </div>
  );
}
