"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AccountMenu, AccountPlaceholder } from "@/components/auth/AccountMenu";
import { Logo } from "@/components/ui/Logo";
import { SearchField } from "@/components/ui/SearchField";
import { SAMPLE_DATA } from "@/lib/site";
import styles from "./SiteHeader.module.css";

const NAV: { href: string; label: string }[] = [
  { href: "/", label: "Home" },
  { href: "/topics", label: "Topics" },
  { href: "/courses", label: "Courses" },
];

interface SiteHeaderProps {
  /** The player runs wider than the other pages. */
  wide?: boolean;
}

/**
 * Logo, nav and the account. Home shows the nav up front because the page
 * itself is a search; every other page carries the search bar instead.
 */
export function SiteHeader({ wide }: SiteHeaderProps) {
  const path = usePathname();
  const home = path === "/";
  // The sign-in page is a screen of its own, with the logo in its panel.
  if (path === "/sign-in") return null;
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
        {/* The sample-data build runs without the api, so there is no one to sign in to. */}
        {!SAMPLE_DATA && (
          <div className={styles.account}>
            <Suspense fallback={<AccountPlaceholder />}>
              <AccountMenu />
            </Suspense>
          </div>
        )}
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
