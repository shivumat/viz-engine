# Fonts

`bricolage-grotesque-latin-650.woff2` is Bricolage Grotesque (SIL OFL 1.1, `OFL.txt`) cut to the one
weight the bench uses: the narration is set at 650 and nothing else uses the lab display face. The
variable file it comes from covers 200 to 800 and weighs 41.3 KB; this static instance weighs 22.2 KB,
which keeps the font payload inside the 120 KB budget (W2). The glyph set, character map and
OpenType features are unchanged; only the other weights and the TrueType hinting are gone.

Source: `@fontsource-variable/bricolage-grotesque` (pinned in `package.json`),
`files/bricolage-grotesque-latin-wght-normal.woff2`.

To cut it again (Python with `fonttools` and `brotli`):

```sh
SRC=node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2
fonttools varLib.instancer "$SRC" wght=650 -o b650.ttf
pyftsubset b650.ttf --unicodes="*" --layout-features="*" --glyph-names --notdef-outline \
  --name-IDs="*" --name-languages="*" --no-hinting --flavor=woff2 --output-file=b650.woff2
```

Then set name IDs 1, 4 and 6 to "Bricolage Grotesque 650" / `BricolageGrotesque-650` and drop
the `STAT` table, so the font doesn't describe itself as the variable file's default instance.

If the narration's weight changes, cut a new instance at that weight: the browser will not
synthesise a different weight from this file without faking it.
