import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@shivumat/tokens/tokens.css";
import "@shivumat/tokens/viz.css";
import "@shivumat/tokens/base.css";
import "@shivumat/tokens/motion.css";
/* Moods (D40): the site reads in marginalia; the bench is scoped to lab. */
import "@shivumat/tokens/moods/marginalia.css";
import "@shivumat/tokens/moods/lab.css";
import "@shivumat/viz-react/styles.css";
import "./globals.css";

import { moods, toHex } from "@shivumat/tokens";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteAnalytics } from "../components/SiteAnalytics";
import { benchCss } from "../lib/bench-theme";
import { LAUNCHED, SITE_NAME, SITE_URL } from "../lib/site";

/**
 * The lab mood's display face (the bench's narration and titles). Loaded through next/font, not
 * the fontsource stylesheet, for two things the stylesheet can't do: a preload, so the face is
 * usually there before first paint, and a fallback with Bricolage's metrics, so text set in the
 * fallback takes the same space. Without them, the swap re-wrapped the narration into a larger
 * box after the scripts had run, and Lighthouse counted that late repaint as the page's LCP.
 * The file is a static 650 cut of the latin variable font (assets/fonts/README.md): the narration
 * is the only text in this face, so the other weights were 19 KB nobody saw. globals.css points
 * --tk-font-display at it.
 */
const display = localFont({
  src: "../assets/fonts/bricolage-grotesque-latin-650.woff2",
  weight: "650",
  display: "swap",
  variable: "--vz-font-display",
  adjustFontFallback: "Arial",
});

export const metadata: Metadata = {
  title: { default: "DSA Visualizer", template: "%s · DSA Visualizer" },
  description:
    "Step through algorithms one action at a time, with the code line, variables and cost of every step.",
  metadataBase: new URL(SITE_URL),
  openGraph: { siteName: SITE_NAME, type: "website" },
  twitter: { card: "summary_large_image" },
  // Quiet until the week-10 launch (D37): reachable by link, not listed by search engines.
  robots: LAUNCHED ? { index: true, follow: true } : { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: toHex(moods.marginalia.palette.light.bg) },
    { media: "(prefers-color-scheme: dark)", color: toHex(moods.marginalia.palette.dark.bg) },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-mood="marginalia" className={display.variable}>
      <head>
        {/* Bench theme: token values, generated at build time (lib/bench-theme.ts). */}
        <style dangerouslySetInnerHTML={{ __html: benchCss }} />
      </head>
      <body data-tk-texture>
        <a className="vz-skip" href="#main">
          Skip to content
        </a>
        <header className="vz-site">
          <Link href="/" className="vz-brand">
            DSA Visualizer
          </Link>
          {LAUNCHED ? null : <span className="vz-badge">preview</span>}
        </header>
        <main id="main" className="vz-main">
          {children}
        </main>
        <footer className="vz-footer">
          <p>
            Anonymous visit counts, no cookies. Browsers that send Do Not Track or Global Privacy
            Control aren&rsquo;t counted. <a href="https://www.shivumat.me/privacy">Privacy</a>
          </p>
        </footer>
        <SiteAnalytics />
      </body>
    </html>
  );
}
