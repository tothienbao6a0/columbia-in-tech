# Design direction

What the site is for: make the most accomplished Columbia alumni in tech want to
be part of CIT, while staying open to every eligible alum (no application,
events stay open). Source: "CIT Brand | Working Doc v2" (Nov 2026) and Irene &
Hadley's mockup.

## The feel

Visual elegance. Clean, quiet, confident, and a little delightful. References,
and what we take from each:

- **dmcg.co** — enormous white space; tiny UI type in the corners; one object
  floating as the hero; huge confident wordmarks. Restraint is the luxury.
- **vanschneider.com/blog** — big editorial display type. Typography is the
  decoration.
- **baothiento.com** — warm off-white ground; soft, rounded, *filled* cards
  with no borders; small centered labels; calm.
- **agentiquette.dev** — a centered pill segmented nav; an arc of colorful
  rounded tiles as a playful hero; list rows of icon tile + title + subtitle +
  chevron, separated by space, not lines.

## Hard rules

- **No lines.** No hairlines, rules, dividers, borders, outlines, fluting, or
  table grids. Separate things with space, fill, and radius. (`--border` is
  transparent on purpose.) Focus rings are the one exception.
- **Fills, not frames.** The only container is a soft rounded surface:
  `.surface` / `bg-surface` (radius ~1.75rem), `bg-surface-2` for inset/hover,
  `bg-ink` for the rare dark card. Floating objects get `shadow-[var(--shadow-float)]`;
  quiet chips get `shadow-[var(--shadow-soft)]`.
- **Generous space.** Sections breathe: `py-28 sm:py-40` is normal. When in
  doubt, add space and remove an element.
- **One typeface: Allo. No exceptions.** ([allo.joshpuckett.me](https://allo.joshpuckett.me), OFL, npm `allo-font`; variable weight, roundness, optical size.) No serif, no mono, no italics, no
  uppercase tracked labels. Hierarchy comes from size, weight (400/500), and
  color only. Display with `.display` (weight 500, tight tracking). An accent
  phrase in a headline is the same face in a quieter color: `<span class="accent">`.
  Small labels with `.label` (13px, 500, muted, sentence case). Body in
  `text-muted-foreground`, `text-lg` for ledes.
- **Centered compositions** for openers (`SectionIntro`), asymmetric grids
  inside sections when content needs it.
- **Color is rare.** Warm white ground, near-black ink. Columbia blue
  (`bg-columbia`, `text-columbia-deep`, `bg-columbia-ink`) is the accent; tile
  art may use a small harmonious palette of soft gradients.
- **Motion is soft.** `data-reveal` on blocks (fade + rise + blur-in), stagger
  with `style="--reveal-delay: 80ms"`; `animate-rise` for hero entrances;
  ease `--ease-out-soft`; hover lifts of 2–4px. Everything respects
  `prefers-reduced-motion`; content is visible with no JS.
- No emoji, no stock photos, no gradient-wash backgrounds, no fake data.
- Accessible: real `<a>`/`<button>`/`<label>`, 4.5:1 text, ≥44px targets,
  works at 375px with no horizontal scroll.

## Stack

- Next.js 16 App Router, Tailwind v4, **shadcn/ui** (`src/components/ui/*`,
  style `radix-nova`; add more with `pnpm dlx shadcn@latest add <name>`), motion
  for animation, three.js for the home hero world (`src/components/walk/`).
- Server components by default; `'use client'` only for interactivity.
- Shared: `src/app/layout.tsx` (fixed header with pill nav, footer, reveal),
  `src/components/SectionIntro.tsx`, `src/components/Logo.tsx`,
  `src/components/site/*`, `src/lib/palette.ts` (the one tile palette).
- Copy comes from `src/data/site.ts`. Arithmetic (formatting, projection, URL
  building) lives in `src/lib/*.ts` with a `*.test.ts` beside it.
