/**
 * Where the site lives and whether it is launched. Until launch (D37, week 10) every page
 * carries noindex; flipping LAUNCHED is the one change that makes the site indexable.
 */
export const LAUNCHED = false;

export const SITE_URL = (
  process.env["NEXT_PUBLIC_SITE_URL"] ??
  (process.env["VERCEL_PROJECT_PRODUCTION_URL"]
    ? `https://${process.env["VERCEL_PROJECT_PRODUCTION_URL"]}`
    : "http://localhost:3000")
).replace(/\/$/, "");

export const SITE_NAME = "DSA Visualizer";
