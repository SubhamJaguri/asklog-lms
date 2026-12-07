import type { ReactNode } from "react";
import { Icon } from "./Icon";
import styles from "./Tag.module.css";

/** A small label: "Up next" (amber), "Course video" (ink). */
export function Tag({ tone, children }: { tone: "amber" | "ink" | "teal"; children: ReactNode }) {
  return <span className={`${styles.tag} ${styles[tone]}`}>{children}</span>;
}

/** Marks the streamer's chosen best explanation, with a star and words. */
export function PickBadge({ name = "Subham", suffix = "" }: { name?: string; suffix?: string }) {
  return (
    <span className={styles.pick}>
      <Icon name="star" size={13} />
      {name}&apos;s pick{suffix}
    </span>
  );
}
