import type { MetadataRoute } from "next";
import { SITE_URL } from "../lib/site";

/**
 * Crawlers (search and AI) may fetch everything; until launch the pages themselves say
 * noindex (lib/site.ts LAUNCHED), which a crawler can only see if it is allowed in.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: "/" }], sitemap: `${SITE_URL}/sitemap.xml` };
}
