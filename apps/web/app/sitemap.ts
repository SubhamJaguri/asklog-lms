import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Written to out/sitemap.xml by the static export. Topic and section pages
// join it once the api lists them at build time.
export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/topics`, changeFrequency: "weekly", priority: 0.8 },
  ];
}
