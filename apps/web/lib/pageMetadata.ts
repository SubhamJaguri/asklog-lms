import type { Metadata } from "next";
import { SITE_DESCRIPTION, SITE_NAME } from "./site";

interface PageMetadata {
  /** The page's own title; the layout adds " · asklog learn". */
  title?: string;
  description?: string;
  /** The page's path, for its canonical link and og:url. */
  path: string;
  /** Pages that should stay out of search results, such as error pages. */
  noindex?: boolean;
}

/** Title, description, canonical link and Open Graph for one page. */
export function pageMetadata({ title, description = SITE_DESCRIPTION, path, noindex }: PageMetadata): Metadata {
  const ogTitle = title ? `${title} · ${SITE_NAME}` : SITE_NAME;
  return {
    ...(title ? { title } : {}),
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "en_US",
      title: ogTitle,
      description,
      url: path,
    },
    twitter: { card: "summary", title: ogTitle, description },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
  };
}
