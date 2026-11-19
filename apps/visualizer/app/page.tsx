import Link from "next/link";
import { CATALOG, TOPICS } from "../lib/catalog";

export default function Home() {
  return (
    <>
      <header className="vz-intro">
        <h1 className="vz-title">Watch an algorithm think</h1>
        <p className="vz-lede">
          Step forward and back one action at a time. Every step shows the line of code it runs, the
          variables it changed and what it has cost so far.
        </p>
      </header>

      {Object.entries(TOPICS).map(([topic, info]) => (
        <section key={topic} className="vz-topic" aria-labelledby={`topic-${topic}`}>
          <h2 id={`topic-${topic}`} className="vz-topic-title">
            {info.title}
          </h2>
          <p className="vz-topic-summary">{info.summary}</p>
          <ul className="vz-cards">
            {CATALOG.filter((e) => e.meta.topic === topic).map(({ meta, summary }) => (
              <li key={meta.id}>
                <Link className="vz-card" href={`/${topic}/${meta.id}`}>
                  <span className="vz-card-title">{meta.title}</span>
                  <span className="vz-card-summary">{summary}</span>
                  <span className="vz-card-meta">
                    {meta.complexity.time} time · {meta.complexity.space} space
                  </span>
                </Link>
              </li>
            ))}
            {topic === "sorting" ? (
              <li>
                <Link className="vz-card vz-card-compare" href="/sorting/compare">
                  <span className="vz-card-title">Compare two sorts</span>
                  <span className="vz-card-summary">
                    Race any two of them on the same values and watch the counters.
                  </span>
                  <span className="vz-card-meta">side by side · one clock</span>
                </Link>
              </li>
            ) : null}
          </ul>
        </section>
      ))}
    </>
  );
}
