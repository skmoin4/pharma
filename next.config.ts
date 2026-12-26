import type { NextConfig } from "next";

/**
 * `npm run build:kiosk` sets KIOSK_EXPORT=1: a static export (out/) that the
 * exhibition stand PC serves from disk, offline.
 */
const kioskExport = process.env.KIOSK_EXPORT === "1";

const nextConfig: NextConfig = {
  ...(kioskExport && {
    output: "export",
    trailingSlash: true,
    images: { unoptimized: true },
  }),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
