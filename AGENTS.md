READ ~/bao-agent-scripts/AGENTS.md BEFORE ANYTHING (skip if missing).

# Columbia in Tech website

Static marketing site for Columbia in Tech, an alumni community. Astro 7,
Tailwind v4, shadcn/ui (React islands only where interactive). pnpm (see `pnpm-lock.yaml`), Node 22 (`.node-version`).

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
  Every page uses `src/layouts/Base.astro`; section openers use `SectionIntro`.
- shadcn components live in `src/components/ui/` (style `radix-nova`); add more
  with `pnpm dlx shadcn@latest add <name>`. `--border` is transparent on purpose:
  the design has no lines.
- In `.astro` files, shadcn `asChild` does not work (Astro wraps children in
  `<astro-slot>`): style a plain `<a>` with `buttonVariants()` instead. Compose
  multi-part primitives (e.g. `Avatar` + `AvatarFallback`) inside one `.tsx`
  wrapper; nesting them from `.astro` renders separate React roots and throws.

## Agent surface

- `/llms.txt`, `/site.json`, `/robots.txt` are generated at build time from
  `src/data/site.ts` by the pure functions in `src/lib/agent.ts`. The endpoint
  files in `src/pages/` only call them. Change the output there, with a test in
  `src/lib/agent.test.ts`.
- `site.json` carries `schemaVersion`. Bump `SITE_JSON_SCHEMA_VERSION` when a
  field is renamed or removed; additions do not need a bump.

## Code

- Arithmetic and formatting go in `src/lib/*.ts` with a `*.test.ts` beside it.
  Components stay thin.

## Gate

Same steps as CI (`.github/workflows/ci.yml`), in order:

- `pnpm typecheck` (`astro check`, covers `.astro` and `.ts`)
- `pnpm test` (vitest)
- `pnpm build`

`pnpm check` runs all three.

## Dev server

- `pnpm dev`. In Astro 7 it daemonizes and prints its pid; stop it with
  `pnpm astro dev stop` or by that pid, not by killing the pnpm wrapper.

## Commits

- Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`).
