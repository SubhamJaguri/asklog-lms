import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { Icon } from "./Icon";
import styles from "./Chip.module.css";

interface ChipProps {
  href: string;
  size?: "sm" | "md";
  children: ReactNode;
}

/** A topic or a suggested search. Always a link. */
export function Chip({ href, size = "md", children }: ChipProps) {
  return (
    <Link href={href} className={`${styles.chip} ${styles[size]} hit`}>
      {children}
    </Link>
  );
}

interface FilterChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> {
  selected: boolean;
  children: ReactNode;
}

/** A toggle button. Selected is ink and also carries a check mark. */
export function FilterChip({ selected, children, className, ...rest }: FilterChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={[styles.filter, selected && styles.selected, "hit", className].filter(Boolean).join(" ")}
      {...rest}
    >
      {selected && <Icon name="check" size={14} strokeWidth={2.4} />}
      {children}
    </button>
  );
}

interface SelectChipProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  children: ReactNode;
}

/**
 * A native select drawn as an outlined chip, such as "Any length". The select
 * itself is the 44 px target; the chip is drawn behind it.
 */
export function SelectChip({ label, children, className, ...rest }: SelectChipProps) {
  return (
    <span className={[styles.selectWrap, className].filter(Boolean).join(" ")}>
      <select aria-label={label} className={styles.select} {...rest}>
        {children}
      </select>
      <Icon name="chevronDown" size={14} strokeWidth={2} className={styles.chevron} />
    </span>
  );
}
