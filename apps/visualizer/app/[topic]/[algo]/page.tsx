import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Visualizer } from "../../../components/Visualizer";
import { ALGORITHMS, findEntry, TOPICS, traceOf } from "../../../lib/registry";

interface Params {
  topic: string;
  algo: string;
}

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return ALGORITHMS.map(({ algorithm }) => ({
    topic: algorithm.meta.topic,
    algo: algorithm.meta.id,
  }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { topic, algo } = await params;
  const entry = findEntry(topic, algo);
  return entry ? { title: entry.algorithm.meta.title, description: entry.summary } : {};
}

export default async function AlgorithmPage({ params }: { params: Promise<Params> }) {
  const { topic, algo } = await params;
  const entry = findEntry(topic, algo);
  if (!entry) notFound();
  const { meta } = entry.algorithm;
  const trace = traceOf(entry);

  return (
    <>
      <nav className="vz-crumbs" aria-label="Breadcrumb">
        <Link href="/">All algorithms</Link>
        <span aria-hidden="true">/</span>
        <span>{TOPICS[topic]?.title ?? topic}</span>
      </nav>
      <header className="vz-algo-header">
        <h1 className="vz-title vz-algo-title">{meta.title}</h1>
        <p className="vz-algo-summary">{entry.summary}</p>
        <p className="vz-meta">
          {meta.complexity.time} time · {meta.complexity.space} space · input{" "}
          {entry.input.join(", ")}
        </p>
      </header>
      <Visualizer trace={trace} bounds={entry.bounds(entry.input.length)} />
    </>
  );
}
