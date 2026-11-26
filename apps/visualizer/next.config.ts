import type { NextConfig } from "next";
import { securityHeaders } from "./lib/security-headers";

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The share-preview function reads its fonts at request time (lib/og.tsx).
  outputFileTracingIncludes: {
    "/og/[topic]/[algo]": ["./assets/og-fonts/*"],
  },
  async headers() {
    return securityHeaders({
      dev: process.env.NODE_ENV === "development",
      // Vercel serves HTTPS; `next start` in tests and locally is plain HTTP.
      https: process.env.VERCEL === "1",
    });
  },
};

export default config;
