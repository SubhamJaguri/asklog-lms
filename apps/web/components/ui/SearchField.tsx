"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Icon } from "./Icon";
import styles from "./SearchField.module.css";

interface SearchFieldProps {
  /** Hero (64 px, 2 px ink border) on home; a 44 px bar elsewhere. */
  variant?: "hero" | "bar";
  defaultValue?: string;
  placeholder?: string;
  /** Called instead of navigating to /search. */
  onSearch?: (query: string) => void;
  autoFocus?: boolean;
  className?: string;
}

/** Search any topic. The bar takes a "/" shortcut from anywhere on the page. */
export function SearchField({
  variant = "bar",
  defaultValue = "",
  placeholder = "Search any topic",
  onSearch,
  autoFocus,
  className,
}: SearchFieldProps) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(defaultValue);

  useEffect(() => setValue(defaultValue), [defaultValue]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      input.current?.focus();
      input.current?.select();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function submit(e: FormEvent) {
    e.preventDefault();
    const q = value.trim();
    if (!q) {
      input.current?.focus();
      return;
    }
    if (onSearch) onSearch(q);
    else router.push(`/search?q=${encodeURIComponent(q)}`);
  }

  const hero = variant === "hero";
  const active = !hero && value.length > 0;
  return (
    <form
      role="search"
      onSubmit={submit}
      className={[styles.field, styles[variant], active && styles.active, className].filter(Boolean).join(" ")}
    >
      <Icon name="search" size={hero ? 22 : 18} strokeWidth={2} className={styles.icon} />
      <input
        ref={input}
        type="search"
        name="q"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        aria-label="Search any topic"
        autoComplete="off"
        enterKeyHint="search"
        autoFocus={autoFocus}
        className={styles.input}
      />
      {hero ? (
        <button type="submit" className={styles.submit}>
          Search
        </button>
      ) : value ? (
        <button
          type="button"
          className={`${styles.clear} hit`}
          aria-label="Clear search"
          onClick={() => {
            setValue("");
            input.current?.focus();
          }}
        >
          <Icon name="close" size={16} strokeWidth={2} />
        </button>
      ) : (
        <kbd className={styles.kbd} aria-hidden="true">
          /
        </kbd>
      )}
    </form>
  );
}
