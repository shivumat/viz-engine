import Link from "next/link";
import { ALGORITHMS, TOPICS } from "../lib/registry";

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
            {ALGORITHMS.filter((e) => e.algorithm.meta.topic === topic).map(
              ({ algorithm, summary }) => (
                <li key={algorithm.meta.id}>
                  <Link className="vz-card" href={`/${topic}/${algorithm.meta.id}`}>
                    <span className="vz-card-title">{algorithm.meta.title}</span>
                    <span className="vz-card-summary">{summary}</span>
                    <span className="vz-card-meta">
                      {algorithm.meta.complexity.time} time · {algorithm.meta.complexity.space}{" "}
                      space
                    </span>
                  </Link>
                </li>
              ),
            )}
          </ul>
        </section>
      ))}
    </>
  );
}
