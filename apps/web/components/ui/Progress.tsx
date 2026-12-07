import styles from "./Progress.module.css";

interface ProgressProps {
  done: number;
  total: number;
  /** The count in words next to the bar, such as "5 / 13 done". */
  suffix?: string;
  /** What the bar measures, for its accessible name. */
  label?: string;
}

/** A teal bar, always with the count in words. */
export function Progress({ done, total, suffix = "", label = "Course progress" }: ProgressProps) {
  const value = total > 0 ? Math.min(done / total, 1) : 0;
  return (
    <div className={styles.progress}>
      <div
        className={styles.bar}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-valuetext={`${done} of ${total} done`}
      >
        <span style={{ width: `${value * 100}%` }} />
      </div>
      <span className={`${styles.count} t-mono`} aria-hidden="true">
        {done} / {total}
        {suffix && ` ${suffix}`}
      </span>
    </div>
  );
}
