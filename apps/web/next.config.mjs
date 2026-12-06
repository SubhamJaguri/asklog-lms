/** @type {import('next').NextConfig} */
const nextConfig = {
  // Client-side rendered: `next build` writes a static site to `out/`.
  output: "export",
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
};

export default nextConfig;
