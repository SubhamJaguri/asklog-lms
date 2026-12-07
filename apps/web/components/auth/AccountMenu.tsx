"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { buttonClass } from "@/components/ui/Button";
import { signInHref, signOut, useUser } from "@/lib/auth";
import styles from "./AccountMenu.module.css";

/** The header's account corner: "Sign in" when signed out, the learner's menu when in. */
export function AccountMenu() {
  const user = useUser();
  const path = usePathname();

  // Keeps the corner's size while the session loads, so the header does not jump.
  if (user === undefined) return <span className={styles.placeholder} aria-hidden="true" />;
  if (user === null) {
    return (
      <Link href={signInHref(path)} className={buttonClass({ variant: "ink", size: "sm" })}>
        Sign in
      </Link>
    );
  }
  return <Menu name={user.name || user.email} email={user.email} />;
}

function Menu({ name, email }: { name: string; email: string }) {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function leave() {
    setLeaving(true);
    try {
      await signOut();
      setOpen(false);
    } finally {
      setLeaving(false);
    }
  }

  return (
    <div ref={root} className={styles.root}>
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-label={`Account: ${name}`}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        <Avatar name={name} />
      </button>
      {open && (
        <div id={menuId} className={styles.panel}>
          <div className={styles.who}>
            <p className={styles.name}>{name}</p>
            {name !== email && <p className={styles.email}>{email}</p>}
          </div>
          <button type="button" className={styles.item} onClick={leave} disabled={leaving}>
            {leaving ? "Signing out…" : "Sign out"}
          </button>
        </div>
      )}
    </div>
  );
}
