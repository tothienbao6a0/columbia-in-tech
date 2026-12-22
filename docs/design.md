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
- **baothiento.com** — warm off-white ground; calm; small labels.
- **afterimage.id, linear.app, stripe.com** — the bar for craft. Quiet and
  serious; type and spacing do the work, and nothing is on a page that the
  page does not need.

## Alumni, not campus

Feedback, Dec 2026: the Columbia campus gave the site a college feel, while the
community is mostly working alumni. So:

- **The world is two cities**, New York and San Francisco, where the chapters
  are. It was Morningside Heights, with Low Library on the crest, and a campus
  reads as admissions material.
- **Work leads, Columbia follows.** Say what people do before where they
  studied. School names appear where eligibility needs them and never open a
  page; a class year is a quiet fact beside a name. No students, classes or
  campus places in the copy unless a program is really about them.
- **People before claims.** The home page goes: who is here, where they work,
  how it started, a speaker dinner, the numbers, partners, Join. No
  superlatives about ourselves: named people carry the status, and praising
  ourselves costs warmth.
- **Initiatives go in a working alum's order**: events, past speakers, the
  council, then the fellowship and grants.

## Every page is a document

Below the home hero, every page is one column of text on one vertical axis:
a small label on the left (`.label`, about a quarter of the width), the text
on the right, and a lot of space between rows. `src/components/Doc.tsx` is the
whole kit: `Doc` (the page), `Title` (label + h1 + one line), `Row` (label +
text), `Say` (the large statement paragraph), `Note` (muted supporting text),
`Items` (short name + line pairs), `People` (name and class, then role and org),
`More` (a text link with an arrow). The one pill button is `Cta`, at most one
per page.

- **Say it, don't decorate it.** A page is a headline, a few paragraphs and
  the lists the facts need. No card grids, icon tiles,
  carousels, maps or dark feature panels. Bao, Dec 2026, on the previous card-and-tile
  version: "why is there multiple things on multiple pages? … about page to
  have aura … should just be a paragraph or sth clean". The About page is the
  model: a headline and a few short paragraphs, then who runs it, partners, where.
- **Lists are text.** People, partners and areas are written out,
  in a list or a sentence (`listPhrase`), never as tiles or avatars. There are
  two exceptions, both on the home page. "Where members work"
  (`home/Companies.tsx`) shows each company's own logo (Bao, Dec 2026), loose
  on the page with no tiles: every file in `public/logos/` is cropped to its
  edges and set in the heading ink (`#0f1b2d`), never brand colour, and sized
  to equal area (`logoSize`) so none shouts. Map a new one by name in
  `companyLogos` (`site.ts`); without one the name shows as copy. The other is
  the room, "In the room since 2017" (`home/Room.tsx`): real
  faces are the case for the community's caliber (Bao, Dec 2026, after
  cosign.co). They sit small, round and in warm grey, the ink of the hero's
  world, and come to colour only when reached; the line under them names the
  person in copy (on a touch screen the first tap names them, the second opens
  their link). Portraits are each person's LinkedIn photo, 320px, in
  `public/people/`, mapped by name in `portraits` (`site.ts`); a test fails if
  a file is missing.
- **The ask stays in reach.** The home page has one Join button,
  `home/JoinDock.tsx`: it rises under the planet as the hero's line lands, at
  the foot of the screen, and stays there as you scroll; a frosted pill fills
  in around it and the one promise opens out beside it. It steps aside at the
  closing Join row and while you walk the world (Bao, Dec 2026: the hero's
  button should sit below the globe and become the dock).
- **Five text styles, no more.** Bao, Dec 2026: "too much variation in text
  styling within page content". Every word on a page is one of:
  1. **Title** — `.display .t-1`, the page headline only.
  2. **Number** — `.display .t-2`, stats and the fellowship cohort only.
  3. **Copy** — `.copy`, one size for everything a page says: statements,
     list titles, names, notes, links. `Say` is copy in the heading ink,
     `Note` is the same copy muted. Hierarchy inside copy is colour alone;
     never a smaller or larger paragraph.
  4. **Small** — `.label`: row labels, number labels, fine print.
  5. **Control** — 1rem, buttons and form fields (`Cta`, `JoinForm`).
  The slate-blue accent is for display lines and the mark, never copy. A list
  item is two lines of copy: ink then muted (people: name and class, then
  role and org; a class year never breaks, see `unbroken`). Inside a row there
  are two gaps: the paragraph gap between copy, and one block gap (`mt-12`).
- **Numbers hold still.** The home stats are set, not counted up: animating
  our own size asks to be admired. A number's `$`
  and `+` are set small, raised and in the accent (`.affix`), so the figure
  leads.

## The mark

The logo is **∈**, "is an element of": Columbia in Tech in one glyph. The
curve is Allo's own C (Regular, ROND 55, display optical size), the same C
that starts "Columbia", so mark and wordmark are one family. The bar inside
it, in `--columbia-bright`, is the element, the "in": it floats free of the
bowl (an element held by the set, not part of it), runs to the C's tips, and
takes Allo's terminal rounding. An earlier monoline drawing read as a stock
icon, and once the site went to one weight it looked bolder than the type.

`src/components/Logo.tsx` holds the geometry in font units, cut from
`AlloVariable` at wght 400; at `h-[0.752em]` the mark is exactly cap height
plus overshoot, so it can sit in a line of type, and it always does: in the
header it is the wordmark's own size, as tall as the C of Columbia beside it
(Bao, Dec 2026, when it stood twice the capitals' height). The favicon
(`public/favicon.svg`, `favicon.ico`) and `src/app/apple-icon.png` use the
wght 500 cut on a navy tile, heavier for 16px. The footer spells the name out
once, full width: "Columbia ∈ Tech", and the bar slides into the C as it
arrives.

## The world in the footer

The footer closes every page on the hero's own world, live:
`src/components/walk/FooterWorld.tsx` shows a still at once, then loads the
world as the footer comes near and fades it in over it, held on the same pose
(`still.ts` `FOOTER_VIEW`), its life moving. It draws only while on screen;
reduced motion and no WebGL keep the still. Re-shoot the still in `public/art/`
when the pose or the world changes (development: `__footer.view()` to frame it,
then grab the canvas).

No page opens on a picture. About, Initiatives and the 404 once opened on
views of the world (Bao, Dec 2026: "they are not relevant"), and Membership on
the steps of Low with students in the sun, which went with the campus.

The share card (`src/app/opengraph-image.jpg`, `twitter-image.jpg`) has the
hero line baked into a render of the world. Re-shoot it when either changes
(`scripts/og/card.py`), and keep the two `.alt.txt` files in step.

## Craft details

- **Paper.** A fine grain sits under the whole page (`body::before`).
- **Typographic quotes.** Copy in `site.ts` uses ’ and class years read
  "CC ’08". Never a straight `'` in prose.
- **The reading line.** Where the browser has scroll timelines: the label of
  the row crossing a line a third of the way down carries the mark's blue bar,
  and labels stay put (sticky) while their row scrolls. Essay paragraphs wrap
  their text in `<Lit>`, so words brighten as they reach the reading line
  (About and the home intro only). All of it is off under reduced motion.

## Hard rules

- **No lines.** No hairlines, rules, dividers, borders, outlines, fluting, or
  table grids. Separate things with space, fill, and radius. (`--border` is
  transparent on purpose.) Focus rings are the one exception.
- **Fills, not frames.** Where a fill is needed (form fields, the mobile
  menu), it is a soft rounded `bg-surface`, `bg-surface-2` on hover. Most of
  the site needs none.
- **Generous space.** Rows sit `gap-24 sm:gap-36` apart. When in doubt, add
  space and remove an element.
- **One typeface: Allo. No exceptions.** ([allo.joshpuckett.me](https://allo.joshpuckett.me), OFL, npm `allo-font`; variable weight, roundness, optical size. The site serves one file, `public/fonts/allo-cit.woff2`, cut by `scripts/fonts/subset.py` to Regular 400 at ROND 55 with optical size kept: 62 KB, where the full family is 932 KB. Re-cut it rather than loading the package's CSS.) No serif, no mono, no italics, no
  uppercase tracked labels. **One weight and one roundness for every word:**
  Regular 400 at ROND 55, set once on `body`, controls included: a button
  reads as a button by its fill, not its weight. Hierarchy comes from size and
  color only. Controls stay light (Bao, Dec 2026: "make ui elements less
  heavy like nav bar and buttons"): no drop shadows on buttons or the nav, the
  nav is bare text with a soft fill on the current page, the header's Join is
  a soft fill, and the one solid navy pill is the page's own ask (`Cta`, the
  hero's Join, the form's submit). (The site once mixed 400, 420, 500,
  520 and 560 at two roundnesses, and it read as several fonts.) Display with
  `.display` (tight tracking, `--heading` navy-black). An accent phrase is the
  same face in the slate-blue `--accent-ink`: `<Accented text accent />` or
  `<span class="accent">`. Labels with `.label` (14px, muted, sentence case).
- **Left-aligned, one axis.** Text starts at the same x on every page
  (`Doc`'s label column). Only the home hero is centered.
- **Color is rare.** Warm white ground, navy-black headings, slate-blue
  accent: the hero's palette carried down the page. Columbia blue only in the
  mark's bar (`--columbia-bright`), the row marker and the join check.
- **Motion is soft.** Each `Row` reveals on scroll (fade + rise + blur-in);
  `Title` rises in word by word, the hero's own intro (pass it `Accented` or `Words`); leaving the home hero, its line lifts and blurs away and the planet sinks back, tied to the scroll; links draw their underline in
  (`.link-line`); arrows lean the way they go. Ease `--ease-out-soft`. Everything respects
  `prefers-reduced-motion`; content is visible with no JS.
- No emoji, no stock photos, no gradient-wash backgrounds, no fake data. The
  only pictures are the hero's world, the room's portraits and the company logos.
- Accessible: real `<a>`/`<button>`/`<label>`, 4.5:1 text, ≥44px targets,
  works at 375px with no horizontal scroll.

## Stack

- Next.js 16 App Router, Tailwind v4, **shadcn/ui** (`src/components/ui/*`,
  style `radix-nova`; add more with `pnpm dlx shadcn@latest add <name>`), motion
  for animation, three.js for the home hero world (`src/components/walk/`).
- Server components by default; `'use client'` only for interactivity.
- Shared: `src/app/layout.tsx` (fixed header with pill nav, footer, reveal),
  `src/components/Doc.tsx`, `Cta.tsx`, `Arrow.tsx`, `Accented.tsx`,
  `Logo.tsx`, `src/components/site/*`.
- Copy comes from `src/data/site.ts`. Arithmetic (formatting, projection, URL
  building) lives in `src/lib/*.ts` with a `*.test.ts` beside it.
