# Fonts

Bundled so the kiosk builds without downloading anything from Google Fonts (offline machines, CI sandboxes, restricted networks).

| File | Font | Licence |
| --- | --- | --- |
| `bricolage-grotesque-latin-wght.woff2` | Bricolage Grotesque, variable weight 200–800, Latin subset (headings) | SIL Open Font License 1.1, see `OFL-BricolageGrotesque.txt` |
| `figtree-latin-wght.woff2` | Figtree, variable weight 300–900, Latin subset (body text) | SIL Open Font License 1.1, see `OFL-Figtree.txt` |

Files taken from the `@fontsource-variable/bricolage-grotesque` and `@fontsource-variable/figtree` npm packages. They are loaded with `next/font/local` in `pages/_app.tsx`.
