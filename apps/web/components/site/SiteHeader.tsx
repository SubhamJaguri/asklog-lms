"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { buttonClass } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";
import { SearchField } from "@/components/ui/SearchField";
import styles from "./SiteHeader.module.css";

const NAV: { href: string; label: string }[] = [
  { href: "/", label: "Home" },
  { href: "/topics", label: "Topics" },
  { href: "/courses", label: "Courses" },
];

export interface HeaderUser {
  name: string;
}

interface SiteHeaderProps {
  user?: HeaderUser | null;
  /** The player runs wider than the other pages. */
  wide?: boolean;
}

/**
 * Logo, nav and the account. Home shows the nav up front because the page
 * itself is a search; every other page carries the search bar instead.
 */
export function SiteHeader({ user, wide }: SiteHeaderProps) {
  const path = usePathname();
  const home = path === "/";
  return (
    // On a phone the search page brings its own bar (back and the field).
    <header className={`${styles.header} ${path === "/search" ? styles.phoneHidden : ""}`}>
      <div className={`${wide ? "container-wide" : "container"} ${styles.inner}`}>
        <Logo />
        {home ? (
          <Nav path={path} items={NAV} className={styles.navStart} />
        ) : (
          <div className={styles.search}>
            <Suspense fallback={<SearchField shortcut />}>
              <HeaderSearch />
            </Suspense>
          </div>
        )}
        {!home && <Nav path={path} items={NAV.slice(1)} className={styles.navEnd} />}
        <div className={styles.account}>
          {user ? (
            <Link href="/account" className={`${styles.avatarLink} hit`} aria-label={`Account: ${user.name}`}>
              <Avatar name={user.name} />
            </Link>
          ) : (
            <Link href="/sign-in" className={buttonClass({ variant: "outline", size: "sm" })}>
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

function HeaderSearch() {
  const params = useSearchParams();
  const path = usePathname();
  return <SearchField shortcut defaultValue={path === "/search" ? (params.get("q") ?? "") : ""} />;
}

function Nav({ path, items, className }: { path: string; items: typeof NAV; className?: string }) {
  return (
    <nav aria-label="Main" className={`${styles.nav} ${className}`}>
      {items.map((item) => {
        const current = item.href === "/" ? path === "/" : path.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={styles.navLink}
            aria-current={current ? "page" : undefined}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
