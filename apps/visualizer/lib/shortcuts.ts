/**
 * Single-key shortcuts (Space, the arrows, Home/End, "?" on the bench and "/" for search) can be
 * turned off, as WCAG 2.1.4 asks: a speech-input user can trigger them by accident. One choice,
 * kept in localStorage and shared by every component that listens for keys.
 */
import { useSyncExternalStore } from "react";

const KEY = "vz-single-key-shortcuts";
const EVENT = "vz-shortcuts-change";

function read(): boolean {
  try {
    return window.localStorage.getItem(KEY) !== "off";
  } catch {
    return true; // Storage can be blocked; shortcuts stay on.
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function setShortcutsOn(on: boolean): void {
  try {
    window.localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // Not remembered across visits; the event still applies it now.
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Whether single-key shortcuts are on (true on the server and by default). */
export function useShortcutsOn(): boolean {
  return useSyncExternalStore(subscribe, read, () => true);
}

/** True when a key press is going into a field, so a shortcut must not act on it. */
export function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    target.closest("input, textarea, select, [contenteditable='true']") !== null
  );
}
