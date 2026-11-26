/**
 * Shared Open Graph card (1200 × 630), drawn with next/og in IBM Plex on the bench's dark
 * palette. Colours come from the token module, never literals.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { colors, toHex, viz } from "@shivumat/tokens";
import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 } as const;

const c = colors.dark;
const hex = (v: Parameters<typeof toHex>[0]) => toHex(v);

/**
 * The three faces the card uses, copied into the app (OFL, see assets/og-fonts/OFL.txt). Reading
 * them from node_modules worked at build time but not in a Vercel function, where pnpm's
 * symlinked path isn't part of the bundle; next.config.ts traces this folder into the
 * /og/ function explicitly.
 */
async function fonts() {
  const file = (name: string) => readFile(join(process.cwd(), "assets", "og-fonts", name));
  const [sans, sansBold, mono] = await Promise.all([
    file("ibm-plex-sans-latin-400-normal.woff"),
    file("ibm-plex-sans-latin-600-normal.woff"),
    file("ibm-plex-mono-latin-500-normal.woff"),
  ]);
  return [
    { name: "Plex Sans", data: sans, weight: 400 as const },
    { name: "Plex Sans", data: sansBold, weight: 600 as const },
    { name: "Plex Mono", data: mono, weight: 500 as const },
  ];
}

export interface OgCard {
  context: string;
  title: string;
  summary: string;
  meta?: string | undefined;
  /** Bar heights (any scale) for a small array picture; omitted for structures. */
  bars?: readonly number[] | undefined;
}

/** Glyphs missing from the bundled Plex latin subset, mapped to text it has (no network fonts). */
const plain = (t: string) =>
  t
    .replace(/≈/g, "~")
    .replace(/ⁿ/g, "^n")
    .replace(/⁺/g, "+")
    .replace(/₂/g, "2")
    .replace(/[✓✔]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();

export async function ogImage(card: OgCard) {
  const context = plain(card.context);
  const title = plain(card.title);
  const summary = plain(card.summary);
  const meta = card.meta === undefined ? undefined : plain(card.meta);
  const { bars } = card;
  const max = Math.max(1, ...(bars ?? []).map((b) => Math.abs(b)));
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 64,
        background: hex(c.bg),
        color: hex(c.fg),
        fontFamily: "Plex Sans",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ display: "flex", fontSize: 28, color: hex(c.muted) }}>{context}</div>
        <div style={{ display: "flex", fontSize: 68, fontWeight: 600, lineHeight: 1.05 }}>
          {title}
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 30,
            color: hex(c.muted),
            maxWidth: 1000,
            lineHeight: 1.35,
          }}
        >
          {summary}
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
        <div
          style={{ display: "flex", fontFamily: "Plex Mono", fontSize: 24, color: hex(c.muted) }}
        >
          {meta ?? ""}
        </div>
        {bars && bars.length ? (
          <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 150 }}>
            {bars.slice(0, 16).map((b, i) => (
              <div
                key={i}
                style={{
                  width: 26,
                  height: Math.max(8, (Math.abs(b) / max) * 150),
                  borderRadius: 4,
                  background: i === 1 || i === 2 ? hex(viz.compare.color.dark) : hex(c.muted),
                }}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>,
    { ...OG_SIZE, fonts: await fonts() },
  );
}
