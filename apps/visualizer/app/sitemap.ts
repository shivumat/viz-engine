import type { MetadataRoute } from "next";
import { CATALOG } from "../lib/catalog";
import { SITE_URL } from "../lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/sorting/compare`, changeFrequency: "monthly", priority: 0.7 },
    ...CATALOG.map(({ meta }) => ({
      url: `${SITE_URL}/${meta.topic}/${meta.id}`,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ];
}
