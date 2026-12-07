import type { Level as LevelName } from "@/lib/types";
import styles from "./Level.module.css";

const STEPS: Record<LevelName, number> = { beginner: 1, intermediate: 2, advanced: 3 };
const WORDS: Record<LevelName, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

/** Three bars plus the word, so it reads in both themes and in greyscale. */
export function Level({ level, showWord = true }: { level: LevelName; showWord?: boolean }) {
  const on = STEPS[level];
  return (
    <span className={styles.level}>
      <span className={styles.bars} aria-hidden="true">
        {[1, 2, 3].map((i) => (
          <span key={i} className={i <= on ? styles.on : styles.off} />
        ))}
      </span>
      {showWord ? WORDS[level] : <span className="sr-only">{WORDS[level]}</span>}
    </span>
  );
}

export function levelWord(level: LevelName): string {
  return WORDS[level];
}
