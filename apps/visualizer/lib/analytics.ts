/**
 * Product events for the Visualizer (PM W1 analytics spec), sent through Vercel Web
 * Analytics. One wrapper, so the provider can change in one file.
 *
 * Events:
 *   session_start       once per browser session: { entry, device }
 *   play_or_step        once per algorithm page view: the reader moved forward (play or step)
 *   step_back_or_scrub  once per algorithm page view: the reader went back or dragged the strip
 *   share_created       the reader copied a link to a step: { algo, step }
 *   tutor_opened        the reader opened the Step Tutor: { algo }
 *   predict_answered    the reader answered a predict question (D46): { algo, step, correct: 1|0 }
 *   predict_skipped     the reader skipped one question or switched predictions off:
 *                       { algo, scope: "one" | "all" }
 *
 * Activation = sessions with step_back_or_scrub ÷ sessions with play_or_step: people who went
 * back to look again, out of people who started moving. Segments: entry, device.
 *
 * Nothing identifies a person: no cookies, no IDs, no free text. Readers who send Do Not Track
 * or Global Privacy Control send nothing.
 */
import { track } from "@vercel/analytics";

export type VizEvent =
  | "session_start"
  | "play_or_step"
  | "step_back_or_scrub"
  | "share_created"
  | "tutor_opened"
  | "predict_answered"
  | "predict_skipped";

export function privacySignal(): boolean {
  if (typeof navigator === "undefined") return true;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.doNotTrack === "1" || nav.globalPrivacyControl === true;
}

type VaWindow = Window & { va?: (...args: unknown[]) => void; vaq?: unknown[][] };

export function vizEvent(name: VizEvent, data?: Record<string, string | number>): void {
  if (privacySignal()) return;
  try {
    // <Analytics> attaches its queue when it hydrates, which can be after our first event
    // (it sits in a Suspense boundary). track() silently drops events with no queue, so create
    // the same stub the library creates; the analytics script drains it when it loads.
    const w = window as VaWindow;
    w.va ??= (...args: unknown[]) => {
      (w.vaq ??= []).push(args);
    };
    track(name, data);
  } catch {
    // Analytics must never break the page.
  }
}

/** "/sorting/bubble-sort" -> "sorting/bubble-sort"; "/" -> "home". Query strings are dropped. */
export const routeOf = (pathname: string) => pathname.replace(/^\/|\/$/g, "") || "home";
