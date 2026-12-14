# Columbia in Tech

The website for [Columbia in Tech](https://www.columbiaintech.com), a
volunteer-run community of Columbia alumni in technology. A static Astro site styled with Tailwind and shadcn/ui.

## Run locally

Needs Node 22 and pnpm.

```sh
pnpm install
pnpm dev        # http://localhost:4321
pnpm test
pnpm build      # output in dist/
```

## Edit the copy

All text, numbers, and people are in `src/data/site.ts`. Change it there and
every page, plus `/llms.txt` and `/site.json`, follows. An empty list hides its
section, so leave something empty rather than guessing.

How things should look: `docs/design.md`. More routes in `docs/README.md`.

## Open items (need team input)

- **Signup endpoint**: the MailerLite embedded-form URL for `signup.action`.
  Until then the join form composes an email to the team.
- **Team photos and LinkedIn links** for `about.team`.
- **Success stories**: three or four real quotes for `stories`.
- **Member geography**: real member counts by city before the map shows sizes.
- **Logo redo**.
- **Eligibility for graduate alumni**: membership is undergraduate-only (CC,
  SEAS, GS, Barnard) as written; confirm or change.
- **Partner list**: confirm everyone in `about.partners` agrees to be listed.
