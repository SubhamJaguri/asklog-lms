import Link from "next/link";
import { formatTimecode } from "@asklog-lms/design";
import styles from "./Timecode.module.css";

interface TimecodeProps {
  seconds: number;
  href: string;
  /** What the moment is, for the link's accessible name. */
  label?: string;
}

/** Mono on amber-soft; always a link to that moment. */
export function Timecode({ seconds, href, label }: TimecodeProps) {
  const time = formatTimecode(seconds);
  return (
    <Link
      href={href}
      className={`${styles.pill} hit`}
      aria-label={label ? `Play from ${time}: ${label}` : `Play from ${time}`}
    >
      {time}
    </Link>
  );
}
