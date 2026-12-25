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
  above: a rooftop party at dusk, with a bar under an awning, sofas on a
  rug, a few tables, a planted edge, and the dark roofs next door. The 29 people with a portrait are figurines in it, all
  groups together. Pointing at one (or tapping, or tabbing) brings up their
  photograph, name and work.
- **From above, few things, room around them.** Turned down on the way here:
  strings of bulbs (Bao: "a bit distracting", so the lamps are never in view), an all-white room with one
  winding table (no place, no meaning), and a rooftop with the skyline behind
  it (Bao: "make it top down view like before", "elegant"). Traffic below the
  edge went too ("why do we need the cars", "confusing"), and so did still
  water ("wtf is the water for") and sunlit clouds ("the sky is bad", "make
  it dark like a night event"). Whatever is there has to need no explaining.
- **No words on that picture, and no zoom** (Bao: "make it more like a real
  event"). The tagline is there for screen readers only. It is a normal
  event: a version whose room was shaped like the mark was dropped.
- **Home, in order:** the event, where members work, the numbers, the join
  form, and the footer.
- **About is a journey:** campus, New York, the mountains between, San
  Francisco, and what is next. Each stop says one thing (`journey` in
  `site.ts`, with room for a photograph). Under it: the faces, stories and
  photographs (hidden until there are any), and what we run.
- **The journey is one flight, and it scrolls like demo 3.** Bao, Dec 2026: "why
  are all the scenes static", "there's no continuity", and of the film that came
  next: "i want the scroll like demo-3". Scrolling is flying: the camera never
  parks, cuts or fades, and words arrive whole, hold and leave whole while it goes
  on underneath. Off the campus, out between Midtown's towers, over the Rockies,
  through cloud to the Golden Gate, then up until the sky is black and the Earth is
  round. One air and one sun, from morning to sunset.
- **Nothing stands still.** Every picture is alive while nobody scrolls:
  people on the roof talk and shift their weight; over About's cities the cloud moves
  and the air carries us slowly on. It is the quiet kind of life: no sudden moves, and one small
  button stops it. With reduced motion each stop is one still picture.
- **It starts at Columbia as it is, and ends on something being built.** Low
  Library to its published measures: buff limestone, ten columns, Alma Mater, brick
  and copper round it. A white, idealised campus was rejected (Bao, Dec 2026).
  Midtown stands behind it, which is not true to the map: it is there so that the
  flight never has to turn round. The end is a city on a ring round the Earth, its
  near end still open frame, under "What will you build?".
- **The ring stays far away.** Close up it read as a grey toy, with the sun gone
  and no colour left. Now it is thin and long, the sun stays in the frame, and the
  climb stops at 55 km, where the air still has its colours (it was 420).
- **Both pages close on the lion:** the closing line stands in
  the sky over demo 1's little planet, live, then the sign-off.
- **A figurine is a likeness, not a copy.** Hair, glasses, beard and clothes
  follow the portrait; no photograph is ever put on a body. Ask before adding
  somebody, and take them out if they say so.

## One layout, two pages

Bao, Dec 2026, on the first two-page version: "there's no consistency and
cohesiveness within the home page's sections and the about page's too".

- **Every section speaks as About's flight does:** a label, a line, a sentence,
  on the same left edge. `src/components/site/Part.tsx` is the whole kit:
  `Parts`, `Part`, and `Entry` for anything listed. What a section shows stands
  in the right half from a laptop up, and the words wait beside it. Only four
  sizes: `.line`, `.copy`, `.label`, controls; the wordmark is the one large thing.
- **Both pages run the same way:** a picture, the warm white page, the morning
  planet.
- **People are in colour, with their names showing** (`site/Face.tsx`).
- Better was not bigger: a version with huge headlines, logos and a full-width
  photo wall was rejected as having lost the site's elegance.

### Not a cult

The next version tied the pages together by making both of them night, and Bao
said: "this shit looks like a cult". What did it, so nobody does it again:

- a page that is dark from top to bottom, with cream words on it;
- portraits cut out, tinted one colour and fading into the black;
- guests in two silent rows at a long white table with candles, in long dark
  or pale clothes, and a row of backs watching a spaceship. Now: sofas, small
  tables, plants, clothes in colour, and people facing each other;
- lines that recruit: "Some of us.", "Come find them.", "If you're eligible,
  you're in.", "Converge". Say what it is in plain words.

## The older pages are documents

This section describes `/demo-1` and "not found" (`Doc.tsx`). Below its opening picture, every page is one column of text on one vertical axis:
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
  the people on About (`site/Face.tsx`): their photograph, name, class and work,
  the name being their link. Portraits are each person's LinkedIn photo, 320px, in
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

Home opens on a place full of people, About on a flight. Both are realistic, in
low warm light, and the lion's inked planet closes both.

- **The event** (`src/components/roof/`, cards in `src/components/gathering/`): a
  rooftop from above, at dusk. Everybody on the list stands where the page points,
  so they stay put; they talk, drink and shift their weight.
- **The journey** (`src/components/journey/`): drawn live in WebGL2 by demo 3's engine.
  Each stop leaves clear sky where its words go: the words are measured, and the
  camera puts the horizon under them. 6.2 screens of scroll; the film before it took 10.3.
- **The scenes** in the white sections (`public/scenes/`): one per kind of event, the
  Earth by the numbers, friends round a table by the form. They say nothing the
  words beside them do not, so they have no alt text. Give a changed one a new file
  name: `next/image` and browsers keep the old picture under the old one.

### The pictures

`public/roof/` and `public/scenes/` are rendered in Blender by
`scripts/render/`, never drawn by hand; `run.sh` lists every render, and
`web.py` turns them into what the site serves. All of it takes hours: to change
one scene, delete its frames from `scripts/render/out/film/` and run its lines.

- **Realistic, softly lit.** A version drawn live in the lion's inked style was
  tried on both pages and dropped (Bao, Dec 2026: "this style of graphics is
  lowk worse than the other one"). The inked world stays in the footer only.
- **About is not among them.** It was, for a day: 364 rendered frames played by
  the scroll, with a loop at each stop. It parked at every stop, weighed 18 MB,
  and each change cost hours of rendering. Demo 3 feels the way it does because
  it is drawn live, so About is too.
- **Without script or WebGL2** About is a plain page: the same words, in order, on a
  painted sky.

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
  for animation, three.js for demo 1's world (`src/components/walk/`), which is also both footers.
- Server components by default; `'use client'` only for interactivity.
- Shared: `src/app/(site)/layout.tsx` (header, footer),
  `src/components/Doc.tsx`, `Cta.tsx`, `Arrow.tsx`, `Accented.tsx`,
  `Logo.tsx`, `src/components/site/*`.
- Copy comes from `src/data/site.ts`. Arithmetic (formatting, projection, URL
  building) lives in `src/lib/*.ts` with a `*.test.ts` beside it.
