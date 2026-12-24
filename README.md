# Columbia in Tech

The website for [Columbia in Tech](https://www.columbiaintech.com), a
volunteer-run community of Columbia alumni in technology. A Next.js site styled with Tailwind and shadcn/ui.

## Run locally

Needs Node 22 and pnpm.

```sh
pnpm install
pnpm dev        # http://localhost:3000
pnpm test
pnpm build      # output in .next/
```

## Edit the copy

All text, numbers, and people are in `src/data/site.ts`. Change it there and
every page, plus `/llms.txt` and `/site.json`, follows. An empty list hides its
section, so leave something empty rather than guessing.

How things should look: `docs/design.md`. More routes in `docs/README.md`.

## Open items (need team input)

- **TODO, first: signup endpoint.** Every Join link on the site ends at the
  join form on the home page, and with `signup.action` empty the
  form only opens the visitor's email app with a drafted message. Most people
  drop off there, on phones especially. The team picks the service (the code
  expects a MailerLite embedded-form URL) and creates the list; then it is one
  line in `src/data/site.ts`. (Parked by Bao, 2026-12-16.)
- **Company list**: confirm members work at every name in `memberCompanies`.
- **Team photos and LinkedIn links** for `about.team`: with a photo they can
  join the event on the home page and the wall on About.
- **OK from the people modelled**: everyone with a portrait is a figurine in the
  home page's event. Ask them before launch.
- **Photo archive**: photographs of past events for `photoArchive`, and one for
  any stop of `journey`.
- **Testimonies**: three or four real quotes for `stories`.
- **Member geography**: real member counts by city before the map shows sizes.
- **Logo redo**.
- **Eligibility for graduate alumni**: membership is undergraduate-only (CC,
  SEAS, GS, Barnard) as written; confirm or change.
- **Partner list**: confirm everyone in `about.partners` agrees to be listed,
  and the four marked `home` agree to be named on the home page.
- **Hsing Fellowship selectivity**: applicants for the 2024–25 cohort, so "12
  fellows" can read as "12 of N".
- **Writing**: the alumni Q&As from the monthly letter, to publish on the site.
