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

## Two pages, and who they are about

Team feedback, Dec 2026, after five demos. The site is Home and About, and the
older site is kept whole at `/demo-1` (the other demos at `/demo-2` to `-5`).

- **People first, and never anonymous.** Home opens on a real event seen from
  above: last light on a New York rooftop, the floor filling the picture, with
  one long candlelit table, one round bar round an olive tree, and the avenue
  far below its edge. The 29 people with a portrait are figurines in it, all
  groups together. Pointing at one (or tapping, or tabbing) brings up their
  photograph, name and work.
- **From above, few things, room around them.** Turned down on the way here:
  strings of bulbs (Bao: "a bit distracting"), an all-white room with one
  winding table (no place, no meaning), and a rooftop with the skyline behind
  it (Bao: "make it top down view like before", "elegant").
- **No words on that picture, and no zoom** (Bao: "make it more like a real
  event"). The tagline is there for screen readers only. It is a normal
  event: a version whose room was shaped like the mark was dropped.
- **Home, in order:** the event, where members work, the numbers, the join
  form, and the footer.
- **About is a journey:** campus, New York, the country between, San
  Francisco, and what is next. Each stop says one thing (`journey` in
  `site.ts`, with room for a photograph). Under it: the faces, stories and
  photographs (hidden until there are any), and what we run.
- **The two ends rhyme.** It starts at Low Library as it is: its published
  measures, buff limestone, ten columns, Alma Mater, brick and copper round it.
  A white, idealised campus was rejected (Bao, Dec 2026). It ends in a
  room whose window is the half-round one from Low's drum, thirty metres
  high, where the same people look out at a ship being built over the Earth:
  ambitious, bright, and still about them.
- **Both pages close on the lion:** "Converge to define what's next." stands in
  the sky over demo 1's little planet, live, then the sign-off.
- **A figurine is a likeness, not a copy.** Hair, glasses, beard and clothes
  follow the portrait; no photograph is ever put on a body. Ask before adding
  somebody, and take them out if they say so.

## Every page is a document

Below its opening picture, every page is one column of text on one vertical axis:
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
  two exceptions: the company logos and the faces. "Where members work"
  (`home/Companies.tsx`) shows each company's own logo (Bao, Dec 2026), loose
  on the page with no tiles: every file in `public/logos/` is cropped to its
  edges and set in the heading ink (`#0f1b2d`), never brand colour, and sized
  to equal area (`logoSize`) so none shouts. Map a new one by name in
  `companyLogos` (`site.ts`); without one the name shows as copy. The other is
  the wall on About (`journey/Wall.tsx`): everyone cut out in black and white,
  the same size; the heading says who is pointed at, and on a touch screen the
  first tap names them and the second opens their link. Portraits are each person's LinkedIn photo, 320px, in
  `public/people/`, mapped by name in `portraits` (`site.ts`); a test fails if
  a file is missing.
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

## The two pictures

- **The event** (`src/components/gathering/`) is a rendered picture, wide and
  tall, so it is the same with or without script; script adds the cards.
  Never edit where people are by hand: `scripts/render/run.sh` writes it.
- **The journey** (`src/components/journey/`) without WebGL2 or script is its
  words, in order, under the campus. White words need the picture dark behind
  them: check both ends of every crossfade.

The walk through two cities, with its lion, is at `/demo-1`.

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
  (`Doc`'s label column). 
- **Color is rare.** Warm white ground, navy-black headings, slate-blue
  accent: the hero's palette carried down the page. Columbia blue only in the
  mark's bar (`--columbia-bright`), the row marker and the join check.
- **Motion is soft.** Each `Row` reveals on scroll (fade + rise + blur-in);
  `Title` rises in word by word, (pass it `Accented` or `Words`); links draw their underline in
  (`.link-line`); arrows lean the way they go. Ease `--ease-out-soft`. Everything respects
  `prefers-reduced-motion`; content is visible with no JS.
- No emoji, no stock photos, no gradient-wash backgrounds, no fake data. The
  only pictures are the event, the journey, people's portraits, photographs of our
  own events and the company logos.
- Accessible: real `<a>`/`<button>`/`<label>`, 4.5:1 text, ≥44px targets,
  works at 375px with no horizontal scroll.

## Stack

- Next.js 16 App Router, Tailwind v4, **shadcn/ui** (`src/components/ui/*`,
  style `radix-nova`; add more with `pnpm dlx shadcn@latest add <name>`), motion
  for animation, three.js for demo 1's world (`src/components/walk/`); the flight in the journey is plain WebGL2.
- Server components by default; `'use client'` only for interactivity.
- Shared: `src/app/(site)/layout.tsx` (header, footer),
  `src/components/Doc.tsx`, `Cta.tsx`, `Arrow.tsx`, `Accented.tsx`,
  `Logo.tsx`, `src/components/site/*`.
- Copy comes from `src/data/site.ts`. Arithmetic (formatting, projection, URL
  building) lives in `src/lib/*.ts` with a `*.test.ts` beside it.
