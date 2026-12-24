# Docs index

| I want to… | Go to |
| --- | --- |
| change copy, numbers, people, links | `src/data/site.ts` |
| change the look (color, type, spacing, motion) | `docs/design.md`, then `src/styles/global.css` |
| add or restyle a UI primitive | `src/components/ui/*` (shadcn) |
| change the header or footer | `src/app/(site)/layout.tsx`, `src/components/site/*` (page `<head>`: `src/app/layout.tsx`) |
| change the event on the home page, or add somebody to it | `src/components/roof/plan.ts`; people: `src/components/roof/looks.ts`; then `node scripts/stills.mjs` |
| change About's scroll | words: `journey` in `src/data/site.ts`; the way: `src/components/journey/flight.ts`; then `node scripts/stills.mjs` |
| look at the older versions | `/demo-1` to `/demo-5` (`src/app/demo-1/`, `src/app/(demos)/`) |
| add or edit a page | `src/app/(site)/<route>/page.tsx`, built from `src/components/Doc.tsx` |
| change what agents read (`/llms.txt`, `/site.json`, `/robots.txt`) | `src/lib/agent.ts` and its test |
| add formatting or computed values | `src/lib/*.ts` with a `*.test.ts` beside it |
| know the rules before working here as an agent | `AGENTS.md` |
| run, test, or build locally | `README.md` |
| see what CI runs | `.github/workflows/ci.yml` |
| see what is still waiting on the team | `README.md`, "Open items" |
