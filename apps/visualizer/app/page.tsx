import type { ArrayState } from "@shivumat/viz-algorithms";
import type { Trace } from "@shivumat/viz-core";
import { HeroBench } from "../components/HeroBench";
import { MoodMarks } from "../components/MoodMarks";
import { TopicIndex, type IndexEntry, type IndexGroup } from "../components/TopicIndex";
import { CATALOG, findDef, TOPICS } from "../lib/catalog";
import { PATH } from "../lib/path";

const HERO_VALUES = [38, 12, 71, 25, 90, 7, 56, 43, 19, 64, 30, 82];

export default function Home() {
  const quick = findDef("sorting", "quick-sort");
  const heroTrace = quick?.record({ values: HERO_VALUES }) as Trace<ArrayState> | undefined;

  const entries: IndexEntry[] = [
    ...CATALOG.map(({ meta, summary }) => ({
      href: `/${meta.topic}/${meta.id}`,
      topic: meta.topic,
      title: meta.title,
      summary,
      meta: `${meta.complexity.time} time · ${meta.complexity.space} space`,
    })),
    {
      href: "/sorting/compare",
      topic: "sorting",
      title: "Compare two sorts",
      summary: "Race any two of them on the same values and watch the counters.",
      meta: "side by side · one clock",
    },
  ];
  const groups: IndexGroup[] = PATH.map((g) => ({
    title: g.title,
    summary: g.summary,
    topics: g.topics.map((key) => ({
      key,
      title: TOPICS[key]?.title ?? key,
      summary: TOPICS[key]?.summary ?? "",
    })),
  }));

  return (
    <>
      <header className="vz-hero">
        <MoodMarks className="vz-hero-text">
          <h1 className="vz-title vz-hero-title">
            Watch an algorithm <em data-tk-claim>think</em>
          </h1>
          <p className="vz-lede">
            The algorithms and data structures a coding interview expects, one action at a time.
            Each step shows{" "}
            <span data-tk-underline>the line of code it runs, the variables it changed</span> and
            what it has cost against its bound, and you can bring your own input.
          </p>
          <p className="vz-hero-actions">
            <a className="vz-button vz-button-primary" href="#find">
              Find an algorithm
            </a>
            <a className="vz-button" href="/complexity/big-o-growth">
              Start with Big-O
            </a>
          </p>
        </MoodMarks>
        {heroTrace ? <HeroBench trace={heroTrace} href="/sorting/quick-sort" /> : null}
      </header>

      <TopicIndex groups={groups} entries={entries} />
    </>
  );
}
