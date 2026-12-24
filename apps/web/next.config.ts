import type { NextConfig } from "next";

const basePath = process.env.NEXT_BASE_PATH || "";
const apiBaseUrl = process.env.API_BASE_URL || "http://localhost:8000";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["178.236.16.63", "sunny-rentals.online"],
  basePath,
  reactStrictMode: true,
  // Keep title, canonical and social metadata in <head> for every client,
  // including HTML validators and crawlers that do not render streamed metadata.
  htmlLimitedBots: /.*/,
  // Optional isolated output directory for local production verification.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  experimental: {
    inlineCss: true,
    ...(process.env.DIMOHOD_LOW_MEMORY_BUILD === "1"
      ? { cpus: 1, webpackMemoryOptimizations: true }
      : {}),
  },
  images: { qualities: [72, 75, 76, 78, 80, 82, 84, 86, 88] },
  async headers() {
    const imageCacheHeaders = [
      {
        key: "Cache-Control",
        value: "public, max-age=2592000, stale-while-revalidate=86400",
      },
    ];
    return [
      { source: "/images/:path*", headers: imageCacheHeaders },
      { source: "/brand/:path*", headers: imageCacheHeaders },
      { source: "/documents/:path*", headers: imageCacheHeaders },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/yandex-feed.yml",
        destination: `${apiBaseUrl}/api/v1/products/yandex-feed.yml`,
      },
      {
        source: "/api/:path*",
        destination: `${apiBaseUrl}/api/:path*`,
      },
      {
        source: "/media/:path*",
        destination: `${apiBaseUrl}/media/:path*`,
      },
    ];
  },
};

export default nextConfig;
