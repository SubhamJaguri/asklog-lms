import type { ReactNode } from "react";
import { Icon } from "./Icon";
import styles from "./States.module.css";

/** Loading: what is being searched, an amber bar that moves, and skeleton rows. */
export function LoadingState({ label, rows = 3 }: { label: string; rows?: number }) {
  return (
    <div className={styles.panel} role="status" aria-live="polite">
      <p className={styles.loadingLabel}>{label}</p>
      <div className={styles.loadingBar} aria-hidden="true">
        <span />
      </div>
      <div aria-hidden="true">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className={styles.skeletonRow}>
            <span className={styles.skeletonThumb} />
            <span className={styles.skeletonLines}>
              <span style={{ width: `${82 - i * 6}%` }} />
              <span style={{ width: "50%" }} />
              <span style={{ width: `${70 - i * 4}%` }} />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

interface MessageStateProps {
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  note?: ReactNode;
}

/** Nothing matched: an empty ribbon, what was missing, and what is close. */
export function EmptyState({ title, children, actions, note }: MessageStateProps) {
  return (
    <div className={styles.panel}>
      <div className={styles.emptyRibbon} aria-hidden="true">
        <span />
      </div>
      <h2 className={`${styles.title} t-h3`}>{title}</h2>
      {children && <div className={styles.body}>{children}</div>}
      {actions && <div className={styles.actions}>{actions}</div>}
      {note && <p className={styles.note}>{note}</p>}
    </div>
  );
}

/** Something failed on our side. Says so, and offers a way on. */
export function ErrorState({ title, children, actions }: MessageStateProps) {
  return (
    <div className={styles.panel} role="alert">
      <span className={styles.errorIcon}>
        <Icon name="alert" size={20} strokeWidth={2} />
      </span>
      <h2 className={`${styles.title} t-h3`}>{title}</h2>
      {children && <div className={styles.body}>{children}</div>}
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  );
}

/** A grey line of the given width while content loads. */
export function Skeleton({ width = "100%", height = 12 }: { width?: string | number; height?: number }) {
  return <span className={styles.skeleton} style={{ width, height }} aria-hidden="true" />;
}
