import { CATALOG, findDef, TOPICS } from "../../../lib/catalog";
import { ogImage, OG_SIZE } from "../../../lib/og";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "An algorithm page of the DSA Visualizer";

export function generateStaticParams() {
  return CATALOG.map(({ meta }) => ({ topic: meta.topic, algo: meta.id }));
}

export default async function Image({
  params,
}: {
  params: Promise<{ topic: string; algo: string }>;
}) {
  const { topic, algo } = await params;
  const def = findDef(topic, algo);
  const values = def?.defaults.values ?? [];
  return ogImage({
    context: `DSA Visualizer · ${TOPICS[topic]?.title ?? topic}`,
    title: def?.meta.title ?? "DSA Visualizer",
    summary: def?.summary ?? "",
    meta: def ? `${def.meta.complexity.time} time` : undefined,
    bars:
      def?.kind === "sort" || def?.kind === "search" || def?.kind === "pair" ? values : undefined,
  });
}
