"use client";

/**
 * The home index as a path map (owner's pick, D40 follow-up): the five learning stages are
 * the navigation, one topic's pages show at a time in a panel that morphs on switch, and
 * search lives in a command palette ("/" or Ctrl/⌘+K). About two screens instead of ten.
 *
 * The server HTML is the full list (every topic and card, stacked), which is what readers
 * get without JavaScript. After hydration the topic links select instead of scroll, each
 * topic keeps its own URL fragment (#topic-<key>), and only the chosen topic's cards show.
 * Cards are plain links, so the browser's cross-document view transition can carry the
 * card title into the algorithm page's headline.
 */
import { useCallback, useSyncExternalStore, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { vtName } from "../lib/vt";
import { SearchPalette } from "./SearchPalette";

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

const noop = () => () => undefined;
const onHashChange = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

export function TopicIndex({ groups, entries }: { groups: IndexGroup[]; entries: IndexEntry[] }) {
  const enhanced = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  const hash = useSyncExternalStore(
    onHashChange,
    () => window.location.hash,
    () => "",
  );
  const topics = groups.flatMap((g) => g.topics);
  const fromHash = hash.replace(/^#topic-/, "");
  // The URL fragment is the one source of truth, so links, Back and pasted URLs all agree.
  const selected = topics.some((t) => t.key === fromHash) ? fromHash : (topics[0]?.key ?? "");
  const countFor = (topic: string) => entries.filter((e) => e.topic === topic).length;

  const choose = useCallback((key: string, e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const apply = () =>
      flushSync(() => {
        history.replaceState(null, "", `#topic-${key}`);
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      });
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (document.startViewTransition && !reduced) document.startViewTransition(apply);
    else apply();
    const panel = document.getElementById("topic-panel");
    if (panel && panel.getBoundingClientRect().top > window.innerHeight * 0.6)
      panel.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }, []);

  return (
    <div className="vz-index" data-enhanced={enhanced || undefined}>
      <div className="vz-find" id="find">
        <h2 className="vz-find-title">The learning path</h2>
        <p className="vz-find-status">
          {entries.length} pages in {topics.length} topics, in the order they build on each other.
        </p>
        {enhanced ? (
          <SearchPalette
            entries={entries}
            topicTitle={new Map(topics.map((t) => [t.key, t.title]))}
          />
        ) : null}
      </div>

      <nav className="vz-path" aria-label="Topics in learning order">
        <ol className="vz-path-groups">
          {groups.map((g, gi) => (
            <li key={g.title} className="vz-path-group">
              <h3 className="vz-path-title">
                <span className="vz-path-step" aria-hidden="true">
                  {gi + 1}
                </span>
                {g.title}
              </h3>
              <p className="vz-path-summary">{g.summary}</p>
              <ul className="vz-path-topics">
                {g.topics.map((t) => {
                  const n = countFor(t.key);
                  const on = enhanced && t.key === selected;
                  return (
                    <li key={t.key}>
                      <a
                        href={`#topic-${t.key}`}
                        className="vz-path-link"
                        aria-current={on ? "true" : undefined}
                        onClick={enhanced ? (e) => choose(t.key, e) : undefined}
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

      <div id="topic-panel" className="vz-topic-panel">
        {topics.map((t) => {
          const cards = entries.filter((e) => e.topic === t.key);
          if (cards.length === 0) return null;
          return (
            <section
              key={t.key}
              id={`topic-${t.key}`}
              className="vz-topic"
              aria-labelledby={`title-${t.key}`}
              hidden={enhanced && t.key !== selected}
            >
              <h2 id={`title-${t.key}`} className="vz-topic-title">
                {t.title}
              </h2>
              <p className="vz-topic-summary">{t.summary}</p>
              <ul className="vz-cards">
                {cards.map((e) => (
                  <li key={e.href}>
                    {/* A plain link: a full navigation lets the cross-document view transition
                        carry this title into the page headline. Pages are static, so it is fast. */}
                    <a className="vz-card" href={e.href}>
                      <span
                        className="vz-card-title"
                        style={{ viewTransitionName: vtName(e.href) }}
                      >
                        {e.title}
                      </span>
                      <span className="vz-card-summary">{e.summary}</span>
                      <span className="vz-card-meta">{e.meta}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
