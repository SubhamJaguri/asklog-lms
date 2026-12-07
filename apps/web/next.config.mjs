import { siteConfig } from "./lib/origins.mjs";

// A bad address stops the build here, with the variable that is wrong.
const site = siteConfig({
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
  apiUrl: process.env.NEXT_PUBLIC_API_URL,
  sampleData: process.env.NEXT_PUBLIC_SAMPLE_DATA,
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The checked values are what the pages see.
  env: {
    NEXT_PUBLIC_SITE_URL: site.siteUrl,
    NEXT_PUBLIC_API_URL: site.apiUrl,
    NEXT_PUBLIC_SAMPLE_DATA: site.sampleData ? "1" : "0",
  },
  // Client-side rendered: `next build` writes a static site to `out/`.
  output: "export",
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
};

export default nextConfig;
