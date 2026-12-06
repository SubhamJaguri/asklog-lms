import Link from "next/link";
import styles from "./Logo.module.css";

/** The mark is a stream ribbon with its one amber span. "learn" is a placeholder wordmark. */
export function Logo() {
  return (
    <Link href="/" className={styles.logo} aria-label="asklog learn, home">
      <svg className={styles.mark} viewBox="0 0 28 28" aria-hidden="true">
        <rect width="28" height="28" rx="7" fill="var(--ink)" />
        <path d="M6.5 14h15" stroke="var(--on-ink)" strokeOpacity=".55" strokeWidth="1.6" strokeLinecap="round" />
        <rect x="10.5" y="11.75" width="7" height="4.5" rx="2.25" fill="var(--amber)" />
      </svg>
      <span className={styles.word}>asklog</span>
      <span className={styles.sub}>learn</span>
    </Link>
  );
}
