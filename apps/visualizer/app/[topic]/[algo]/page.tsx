import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlgorithmBench } from "../../../components/AlgorithmBench";
import { CATALOG, findDef, TOPICS } from "../../../lib/catalog";
import { SITE_URL } from "../../../lib/site";
import { vtName } from "../../../lib/vt";

interface Params {
  topic: string;
  algo: string;
}

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return CATALOG.map(({ meta }) => ({ topic: meta.topic, algo: meta.id }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { topic, algo } = await params;
  const def = findDef(topic, algo);
  if (!def) return {};
  const path = `/${topic}/${algo}`;
  return {
    title: def.meta.title,
    description: def.summary,
    alternates: { canonical: path },
    openGraph: { title: def.meta.title, description: def.summary, url: path },
  };
}

export default async function AlgorithmPage({ params }: { params: Promise<Params> }) {
  const { topic, algo } = await params;
  const def = findDef(topic, algo);
  if (!def) notFound();
  const { meta } = def;

  return (
    <>
      <nav className="vz-crumbs" aria-label="Breadcrumb">
        <Link href="/">All algorithms</Link>
        <span aria-hidden="true">/</span>
        <span>{TOPICS[topic]?.title ?? topic}</span>
      </nav>
      <header className="vz-algo-header">
        <h1
          className="vz-title vz-algo-title"
          style={{ viewTransitionName: vtName(`/${meta.topic}/${meta.id}`) }}
        >
          {meta.title}
        </h1>
        <p className="vz-algo-summary">{def.summary}</p>
        <p className="vz-meta">
          {meta.complexity.time} time · {meta.complexity.space} space
        </p>
      </header>
      <AlgorithmBench topic={topic} id={algo} initialTrace={def.record(def.defaults)} />
      <script
        type="application/ld+json"
        // Structured data for search: the page teaches one algorithm, interactively.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "LearningResource",
            name: meta.title,
            description: def.summary,
            url: `${SITE_URL}/${topic}/${algo}`,
            learningResourceType: "interactive visualization",
            teaches: TOPICS[topic]?.title ?? topic,
            educationalLevel: "intermediate",
            isAccessibleForFree: true,
            inLanguage: "en",
          }).replace(/</g, "\\u003c"),
        }}
      />
    </>
  );
}
