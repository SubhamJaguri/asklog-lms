import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Written to out/robots.txt by the static export. Nothing is blocked: pages
// that stay out of results say so with noindex, which a crawler can only read
// if it may fetch them.
export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
