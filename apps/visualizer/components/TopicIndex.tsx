"use client";

/**
 * Every page, in learning order, with a filter. All cards are in the server HTML; the filter
 * only hides what does not match, so the page works (unfiltered) without JavaScript.
 */
import Link from "next/link";
import { useId, useMemo, useState } from "react";

export interface IndexEntry {
  href: string;
  topic: string;
  title: string;
  summary: string;
  meta: string;
}

export interface IndexGroup {
  title: string;
  summary: string;
  topics: { key: string; title: string; summary: string }[];
}

const normal = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}\s]/gu, " ");

export function TopicIndex({ groups, entries }: { groups: IndexGroup[]; entries: IndexEntry[] }) {
  const [query, setQuery] = useState("");
  const inputId = useId();
  const statusId = useId();
  const topicTitle = useMemo(
    () => new Map(groups.flatMap((g) => g.topics.map((t) => [t.key, t.title] as const))),
    [groups],
  );
  const terms = normal(query).split(/\s+/).filter(Boolean);
  const matches = (e: IndexEntry) => {
    if (terms.length === 0) return true;
    const hay = normal(`${e.title} ${e.summary} ${topicTitle.get(e.topic) ?? ""} ${e.topic}`);
    return terms.every((t) => hay.includes(t));
  };
  const shown = entries.filter(matches);
  const countFor = (topic: string) => shown.filter((e) => e.topic === topic).length;

  return (
    <div className="vz-index">
      <div className="vz-find" id="find">
        <label htmlFor={inputId} className="vz-find-label">
          Find an algorithm or structure
        </label>
        <div className="vz-find-row">
          <input
            id={inputId}
            type="search"
            className="vz-find-input"
            placeholder="Try “heap”, “shortest path” or “O(n log n)”"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-describedby={statusId}
          />
          {query ? (
            <button type="button" className="vz-button" onClick={() => setQuery("")}>
              Clear
            </button>
          ) : null}
        </div>
        <p id={statusId} className="vz-find-status" role="status">
          {terms.length
            ? shown.length
              ? `${shown.length} of ${entries.length} pages match.`
              : `Nothing matches “${query.trim()}”. Try a shorter word, or clear the search.`
            : `${entries.length} pages in ${topicTitle.size} topics.`}
        </p>
      </div>

      <nav className="vz-path" aria-label="Topics in learning order">
        <ol className="vz-path-groups">
          {groups.map((g) => (
            <li key={g.title} className="vz-path-group">
              <h2 className="vz-path-title">{g.title}</h2>
              <p className="vz-path-summary">{g.summary}</p>
              <ul className="vz-path-topics">
                {g.topics.map((t) => {
                  const n = countFor(t.key);
                  return (
                    <li key={t.key}>
                      <a
                        href={`#topic-${t.key}`}
                        className="vz-path-link"
                        aria-disabled={n === 0 || undefined}
                      >
                        <span>{t.title}</span>
                        <span className="vz-path-count">
                          {n}
                          <span className="vr-sr-only"> {n === 1 ? "page" : "pages"}</span>
                        </span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ol>
      </nav>

      {groups
        .flatMap((g) => g.topics)
        .map((t) => {
          const cards = shown.filter((e) => e.topic === t.key);
          if (cards.length === 0) return null;
          return (
            <section
              key={t.key}
              id={`topic-${t.key}`}
              className="vz-topic"
              aria-labelledby={`title-${t.key}`}
            >
              <h2 id={`title-${t.key}`} className="vz-topic-title">
                {t.title}
              </h2>
              <p className="vz-topic-summary">{t.summary}</p>
              <ul className="vz-cards">
                {cards.map((e) => (
                  <li key={e.href}>
                    <Link className="vz-card" href={e.href}>
                      <span className="vz-card-title">{e.title}</span>
                      <span className="vz-card-summary">{e.summary}</span>
                      <span className="vz-card-meta">{e.meta}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
    </div>
  );
}
