import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@shivumat/tokens/tokens.css";
import "@shivumat/tokens/viz.css";
import "@shivumat/tokens/base.css";
import "@shivumat/viz-react/styles.css";
import "./globals.css";

import { colors, toHex } from "@shivumat/tokens";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { benchCss } from "../lib/bench-theme";
import { LAUNCHED, SITE_NAME, SITE_URL } from "../lib/site";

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
    { media: "(prefers-color-scheme: light)", color: toHex(colors.light.bg) },
    { media: "(prefers-color-scheme: dark)", color: toHex(colors.dark.bg) },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Bench theme: token values, generated at build time (lib/bench-theme.ts). */}
        <style dangerouslySetInnerHTML={{ __html: benchCss }} />
      </head>
      <body>
        <a className="vz-skip" href="#main">
          Skip to content
        </a>
        <header className="vz-site">
          <Link href="/" className="vz-brand">
            DSA Visualizer
          </Link>
          <span className="vz-badge">preview</span>
        </header>
        <main id="main" className="vz-main">
          {children}
        </main>
      </body>
    </html>
  );
}
