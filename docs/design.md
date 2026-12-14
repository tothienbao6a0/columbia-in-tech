# Design direction

What the site is for: make the most accomplished Columbia alumni in tech want to
be part of CIT, while staying open to every eligible alum (no application,
events stay open). Source: "CIT Brand | Working Doc v2" (Nov 2026) and Irene &
Hadley's mockup.

## Tone

- Serious, minimal, confident. "Cool", not "friendly". No emoji, no
  exclamation marks, no stock photos, no gradient washes, no left-border cards.
- Technically fluent: a polished custom build, no iframes or embeds.
- Proud of the people already here. Let real names and companies carry it.
- Never invent a number, quote, or person. Real data lives in
  `src/data/site.ts`; an empty list hides its section.

## System (all in `src/styles/global.css`)

- Ground: paper `--paper` with ink `--ink`; one night band `.night`
  (`--night`) per page at most two, used for emphasis (stats, CTA, footer).
- Accent: Columbia blue `--blue` for fills and on night; `--blue-deep` for
  accent text on paper. Use sparingly.
- Type: Inter Tight (display + body, tight negative tracking, weight 500 for
  headings), IBM Plex Mono for labels, indices, numbers, metadata (`.eyebrow`,
  `.mono`). Scale: `--step--1` … `--step-5`.
- Greco-futurism through structure, not imagery: hairline rules (`.rule`),
  fluting (`.flute`), column grids, numbered indices (`01`, `02`). Large type
  does the work a photo would.
- Layout: `.container` + `.section`; `SectionHead` component for every
  section (index + label left, title right on desktop).
- Motion: `data-reveal` on blocks for a fade-up; stagger with
  `style="--reveal-delay: 80ms"`. Ease `--ease-out`. Everything must respect
  `prefers-reduced-motion` (global CSS already handles `data-reveal`).
- Buttons: `.btn`, `.btn--ghost`; inline links `.link`.
- Accessible: real `<a>`/`<button>`/`<label>`, 4.5:1 text contrast,
  ≥44px targets, works at 375px wide with no horizontal scroll.

## Code

- Copy comes from `src/data/site.ts`. Add fields there rather than hard-coding.
- Arithmetic (formatting, projection, URL building) lives in `src/lib/*.ts`
  with a `*.test.ts` beside it. Components stay thin.
- Scoped `<style>` per component for layout; reuse global primitives.
