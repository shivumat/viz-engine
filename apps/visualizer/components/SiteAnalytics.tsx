"use client";

/**
 * Page views (Vercel Web Analytics: no cookies, nothing personal) plus session_start, once per
 * browser session, with where the reader came in and whether they're on touch or a pointer.
 */
import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import { useEffect } from "react";
import { privacySignal, routeOf, vizEvent } from "../lib/analytics";

const dropIfPrivate = (event: BeforeSendEvent): BeforeSendEvent | null =>
  privacySignal() ? null : event;

export function SiteAnalytics() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem("vz-session")) return;
      sessionStorage.setItem("vz-session", "1");
    } catch {
      return; // no storage (private mode): skip rather than double-count
    }
    vizEvent("session_start", {
      entry: routeOf(window.location.pathname),
      device: window.matchMedia("(pointer: coarse)").matches ? "touch" : "pointer",
    });
  }, []);
  return <Analytics beforeSend={dropIfPrivate} />;
}
