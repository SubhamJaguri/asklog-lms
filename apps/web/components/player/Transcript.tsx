"use client";

import { useEffect, useRef, useState } from "react";
import { formatTimecode } from "@asklog-lms/design";
import { currentIndex } from "@/lib/player";
import type { TranscriptLine } from "@/lib/types";
import styles from "./Player.module.css";

interface Props {
  lines: TranscriptLine[];
  time: number;
  onPlay: (seconds: number) => void;
}

/** The section's transcript. The line playing now is marked; a click plays from a line. */
export function Transcript({ lines, time, onPlay }: Props) {
  const current = currentIndex(lines, time);
  const [follow, setFollow] = useState(false);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    if (!follow || current < 0) return;
    const row = list.current?.children[current] as HTMLElement | undefined;
    const box = list.current;
    if (row && box) box.scrollTo({ top: row.offsetTop - box.offsetTop - 8, behavior: "smooth" });
  }, [follow, current]);

  return (
    <section className={`${styles.card} ${styles.transcript}`} aria-labelledby="transcript-heading">
      <div className={styles.cardHead}>
        <h2 id="transcript-heading">Transcript</h2>
        <span className={`${styles.hint} ${styles.wideOnly}`}>Click a line to play from there</span>
        <button
          type="button"
          className={`${styles.follow} ${styles.narrowOnly}`}
          aria-pressed={follow}
          onClick={() => setFollow(!follow)}
        >
          Follow along
        </button>
      </div>
      <ol ref={list} className={styles.lines}>
        {lines.map((line, i) => (
          <li key={line.startSeconds}>
            <button
              type="button"
              className={styles.line}
              aria-current={i === current ? "true" : undefined}
              onClick={() => onPlay(line.startSeconds)}
            >
              <span className={`t-mono ${styles.lineTime}`}>{formatTimecode(line.startSeconds)}</span>
              <span>{line.text}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
