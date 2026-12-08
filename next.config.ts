import type { NextConfig } from "next";

/* CI static export for GitHub Pages: NEXT_EXPORT=1 switches the build to a
   fully static bundle rooted at /anna-astra/. Local dev stays standalone. */
const isExport = process.env.NEXT_EXPORT === "1";

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_STATIC_EXPORT: isExport ? "1" : "0" },
  ...(isExport
    ? {
        output: "export",
        basePath: "/anna-astra",
        trailingSlash: true,
        images: { unoptimized: true },
        eslint: { ignoreDuringBuilds: true },
      }
    : {
        output: "standalone",
      }),
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
