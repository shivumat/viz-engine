"use client";

/**
 * Search as a command palette: "/" or Ctrl/⌘+K opens it from anywhere on the page, arrow
 * keys move through the results, Enter opens one, Escape closes. Built on <dialog> (focus is
 * trapped and restored natively) and the ARIA combobox pattern with a listbox of links.
 */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useShortcutsOn } from "../lib/shortcuts";
import type { IndexEntry } from "./TopicIndex";

const normal = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}\s]/gu, " ");

export function SearchPalette({
  entries,
  topicTitle,
}: {
  entries: IndexEntry[];
  topicTitle: Map<string, string>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const ids = { input: useId(), list: useId(), status: useId() };
  const singleKeys = useShortcutsOn();

  const terms = useMemo(() => normal(query).split(/\s+/).filter(Boolean), [query]);
  const results = useMemo(
    () =>
      entries.filter((e) => {
        if (terms.length === 0) return true;
        const hay = normal(
          `${e.title} ${e.summary} ${topicTitle.get(e.topic) ?? ""} ${e.topic} ${e.meta}`,
        );
        return terms.every((t) => hay.includes(t));
      }),
    [entries, terms, topicTitle],
  );
  const current = Math.min(active, Math.max(0, results.length - 1));

  const open = () => {
    const d = dialog.current;
    if (!d || d.open) return;
    d.showModal();
    input.current?.select();
  };

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const typing =
        e.target instanceof HTMLElement &&
        e.target.closest("input, textarea, select, [contenteditable]");
      // Ctrl/⌘+K always works; the bare "/" only while single-key shortcuts are on (WCAG 2.1.4).
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing && singleKeys)) {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [singleKeys]);

  const go = (href: string | undefined) => {
    if (href) window.location.assign(href);
  };

  const onInputKey = (e: KeyboardEvent<HTMLInputElement>) => {
    const last = results.length - 1;
    if (e.key === "ArrowDown") setActive(current >= last ? 0 : current + 1);
    else if (e.key === "ArrowUp") setActive(current <= 0 ? last : current - 1);
    else if (e.key === "Home" && e.ctrlKey) setActive(0);
    else if (e.key === "End" && e.ctrlKey) setActive(last);
    else if (e.key === "Enter") go(results[current]?.href);
    else return;
    e.preventDefault();
  };

  useEffect(() => {
    document.getElementById(`${ids.list}-${current}`)?.scrollIntoView({ block: "nearest" });
  }, [current, ids.list]);

  return (
    <>
      <button type="button" className="vz-search-trigger" onClick={open} aria-haspopup="dialog">
        <span>Search {entries.length} pages</span>
        <kbd aria-hidden="true">/</kbd>
      </button>
      <dialog
        ref={dialog}
        className="vz-palette"
        aria-labelledby={ids.input}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close();
        }}
      >
        <div className="vz-palette-box">
          <label htmlFor={ids.input} className="vz-palette-label">
            Find an algorithm or structure
          </label>
          <input
            ref={input}
            id={ids.input}
            className="vz-find-input"
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={ids.list}
            aria-autocomplete="list"
            aria-activedescendant={results.length ? `${ids.list}-${current}` : undefined}
            aria-describedby={ids.status}
            placeholder="Try “heap”, “shortest path” or “O(n log n)”"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onInputKey}
          />
          <p id={ids.status} className="vz-find-status" role="status">
            {terms.length
              ? results.length
                ? `${results.length} of ${entries.length} pages match.`
                : `Nothing matches “${query.trim()}”. Try a shorter word.`
              : `${entries.length} pages. Type to narrow, ↑ ↓ to move, Enter to open.`}
          </p>
          <ul id={ids.list} role="listbox" aria-label="Results" className="vz-palette-results">
            {results.map((e, i) => (
              <li
                key={e.href}
                id={`${ids.list}-${i}`}
                role="option"
                aria-selected={i === current}
                className="vz-palette-option"
                onMouseMove={() => setActive(i)}
                onClick={() => go(e.href)}
              >
                <span className="vz-palette-title">{e.title}</span>
                <span className="vz-palette-meta">
                  {topicTitle.get(e.topic) ?? e.topic} · {e.meta}
                </span>
              </li>
            ))}
          </ul>
          <form method="dialog" className="vz-palette-close">
            <button type="submit" className="vz-button">
              Close
            </button>
          </form>
        </div>
      </dialog>
    </>
  );
}
