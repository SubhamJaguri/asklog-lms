/**
 * The public pages this build ships, for the sitemap. A page joins the list
 * in the same change that adds it under app/; test/seo.test.tsx checks that
 * each one has a page.
 */
export const PUBLIC_ROUTES: { path: string; changeFrequency: "daily" | "weekly"; priority: number }[] = [
  { path: "/", changeFrequency: "daily", priority: 1 },
];
