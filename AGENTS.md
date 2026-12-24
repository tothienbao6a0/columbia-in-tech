READ ~/bao-agent-scripts/AGENTS.md BEFORE ANYTHING (skip if missing).

# Columbia in Tech website

Marketing site for Columbia in Tech, an alumni community. Next.js 16 App Router
(every route prerendered static), Tailwind v4, shadcn/ui, motion. pnpm (see `pnpm-lock.yaml`), Node 22 (`.node-version`).

## Content

- Every word, number, and person on the site lives in `src/data/site.ts`. Pages
  render it; they do not hard-code copy. Add a field there rather than writing
  a string into a page.
- Never invent a number, quote, company, or person. If it is not in the source
  docs or confirmed by the team, it does not go in.
- An empty list hides its section (on the pages and in `/llms.txt`). Leave a
  list empty rather than filling it with placeholders.

## Design

- Rules and tokens: `docs/design.md`. Primitives: `src/styles/global.css`.
  `src/app/(site)/layout.tsx` renders the header and footer of the two real pages,
  Home and About; the older site is whole at `src/app/demo-1/`, the other demos in
  `src/app/(demos)/`. Home and About's sections are all `src/components/site/Part.tsx`
  (`docs/design.md`, "One layout, two pages"; read "Not a cult" there first); the older pages are built from `src/components/Doc.tsx`
  (label column + text column; see `docs/design.md`). Server components by default;
  `'use client'` only where a component needs state, effects or the browser.
- shadcn components live in `src/components/ui/` (style `radix-nova`); add more
  with `pnpm dlx shadcn@latest add <name>`. `--border` is transparent on purpose:
  the design has no lines.
- Every picture on Home and About is demo 1's world (`src/components/walk/`), drawn live, with stills of the same
  world under it for no script, no WebGL and reduced motion. Changing the walk changes them.
  - Home, `src/components/roof/`: `plan.ts` (what stands on the roof, who stands where), `view.ts` (the two cameras),
    `looks.ts` (who looks like what), `crowd.ts` (people, drawn together), `party.ts` (runs it). `src/components/gathering/`
    lays the name cards over it. A new person needs a line in `looks.ts`; `event.test.ts` fails until everybody is in the picture.
  - About, `src/components/journey/`: `flight.ts` (the camera at each point of the scroll, and when the words show),
    `campus.ts`, `ship.ts`, `people.ts` (what this flight adds to the planet), `world.ts` (runs it), `Journey.tsx`.
  - After changing either, retake the stills: `docs/design.md`, "The stills".
- Both footers use demo 1's world (`src/components/walk/FooterWorld.tsx`). Changing the walk changes them.
- Demo 1's hero is a three.js world in `src/components/walk/`: one small
  planet, half New York and half San Francisco.
  - The plan: `world.ts` (the bent main loop, side streets, the avenue each
    side), `layout.ts` (what stands on it), `margin.ts` (the blocks behind the
    street), `fabric.ts` (the town past the avenues), `network.ts` (the streets
    you can walk).
  - Props are plain data (`kit.ts`, `props/*`), authored flat in metres.
    Buildings stand rigid; strips laid along the road bend to the curve
    (`render.ts`). Every side of every building gets seen, so none is left
    blank.
  - The lion: `lion-form.ts` (its anatomy as data, meshed and weighted to bones
    by `sculpt.ts`), `lion.ts` (the skeleton) and `lion-motion.ts` (its gaits: a
    planted paw never slides, and `lion.test.ts` holds it to that). With no one playing
    it does its rounds (`game.ts`, `navigation.ts`). Played, it is `prowl.ts`:
    `run.ts` (speed, grip, skids) plus `climb.ts` (pounces, vaults, walls,
    springs, hanging on the wind) and `cables.ts` (up the bridges). It is free roam:
    no score, no goal, no words but the key hints (`Hud.tsx`). The city answers him
    instead: `toys.ts` (loose things, hydrants that burst; `toys-view.ts` draws them),
    parts marked `soft` in `kit.ts` that spring him, `roar.ts` (what a roar or a hard
    landing does to the street), `fx.ts` (dust, rings, leaves), `water.ts` (the bay's splashes, rings
    and wake; `water-view.ts` draws them). The camera goes round what hides him (`camera.ts` LINES, `terrain.ts` sight).
    `play/` is loaded when play begins, and put away when it ends: `play.ts` conducts, the rest is pure with a `*-view.ts` to draw it.
    One rule: whatever he can touch answers three verbs: hit it (click or J), greet or grab it (F), land on it or roar at it.
    `crowd.ts` (people: they pet, hug, ride, tumble, and always get up; he never harms one), `fight.ts` and `acts.ts` (the combo,
    the dodge on Q, his poses), `foes.ts` (runaway machines only: scout, flyer, heavy), `heat.ts` (trouble brings more, quiet
    lets it go), `hauler.ts` (the big one), `loose.ts` (cars and street furniture, moved by the physics in `toys.ts`).
    `play/play.test.ts` lets a brawler, a friend and an idler loose in all of it.
    What only play shows (`bridge-legs.ts`, the played ground and parts) has its own meshes or shader programs: one
    extra word in a shader the resting page uses changes its rounding, and so its pixels. `playground.test.ts`
    lets two players loose from many starts: never stuck, always a way down.
  - Then life, ground, sky, horizon, ink. Every module
    that computes is pure and tested beside it; `Walk.tsx` only wires them up.
  - Each frame, `cull.ts` leaves out props behind the planet's limb, outside
    the view or smaller than a pixel. The world builds in steps that give the
    main thread back between them (`scene.ts`, `loading.ts`): keep new work at
    load inside a step.
- Development-only inspection: on `/demo-1` `?intro=<ms>` freezes the home intro at that
  moment and `window.__walk` exposes the scene, camera and game state
  (`__walk.cull(false)` draws every prop, to diff or time a frame against
  culling). All are guarded by `NODE_ENV === 'development'` and must not reach production.

## Agent surface

- `/llms.txt`, `/site.json`, `/robots.txt` are generated at build time from
  `src/data/site.ts` by the pure functions in `src/lib/agent.ts`. The route
  handlers in `src/app/llms.txt/`, `src/app/site.json/` and `src/app/robots.ts`
  only call them. Change the output there, with a test in
  `src/lib/agent.test.ts`.
- `site.json` carries `schemaVersion`. Bump `SITE_JSON_SCHEMA_VERSION` when a
  field is renamed or removed; additions do not need a bump.

## Code

- Arithmetic and formatting go in `src/lib/*.ts` with a `*.test.ts` beside it.
  Components stay thin.

## Gate

Same steps as CI (`.github/workflows/ci.yml`), in order:

- `pnpm typecheck` (`tsc --noEmit`)
- `pnpm test` (vitest)
- `pnpm build`

`pnpm check` runs all three.

## Dev server

- `pnpm dev` (http://localhost:3000). One dev server per checkout; `pnpm build`
  shares `.next/`, so don't build while another agent's dev server runs.

## Commits

- Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`).
- Work and push straight on `main`: no feature branches or PRs here (Bao, 2026-12-15).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
