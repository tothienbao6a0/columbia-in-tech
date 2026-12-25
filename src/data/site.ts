/**
 * Every word and number on the site lives here. Pages render this; they do not
 * hard-code copy. Sources: the current columbiaintech.com (Dec 2026), the
 * "CIT Brand | Working Doc v2" proposed copy, and Irene & Hadley's mockup.
 *
 * Rule: no invented numbers. A stat, quote or person goes in only when it is
 * real. Empty lists hide their section.
 */

import type { Logo } from '@/lib/logos';

export const site = {
  name: 'Columbia in Tech',
  short: 'CIT',
  url: 'https://www.columbiaintech.com',
  email: 'team@columbiaintech.com',
  tagline: 'Columbia alumni in tech, from New York to San Francisco.',
  description:
    'Columbia in Tech is a community of founders, operators, and investors in technology who went to Columbia. Open to undergraduate alumni of Columbia College, SEAS, General Studies, and Barnard.',
  disclaimer:
    'Columbia in Tech is an alumni volunteer-led effort. It is not an official program and has no legal affiliation with Columbia University.',
  founded: 2017,
  social: [] as { label: string; href: string }[],
};

/** The site is two pages: Home (with the join form on it) and About. */
export const nav = [{ label: 'About', href: '/about' }];
/** The first version of the site, kept whole at /demo-1. The other demos link into it. */
export const demoNav = [
  { label: 'Membership', href: '/demo-1/membership' },
  { label: 'Initiatives', href: '/demo-1/initiatives' },
  { label: 'About', href: '/demo-1/about' },
];

/** The home page: the gathering, where members work, the numbers, the form, the close. */
export const landing = {
  peopleLabel: 'Members of our council, fellowship mentors, and past speakers',
  companiesLabel: 'Where members work',
  companiesLine: 'Founders, operators, and investors who went to Columbia.',
  companiesNote: 'We keep in touch as careers move between companies, roles, and cities.',
  storyLink: 'How it started',
  glanceLabel: 'At a glance',
  statLabels: ['On the monthly letter', 'At one reunion', 'Hsing Fellows', 'Pledged to grants'],
  joinLabel: 'Join',
  joinTitle: 'Come to the next one.',
  joinNote: 'For undergraduate alumni of Columbia College, SEAS, General Studies, and Barnard. There is no application.',
  /** The close of every page (CIT Brand doc, with Kevin's cut). */
  closing: { line: 'Where Columbia’s sharpest minds in tech converge to define', accent: 'what’s next.' },
};

/**
 * The About page: one flight, five short stops. `photo` is a real photograph
 * from the archive (public/archive/); a stop without one shows only its words.
 */
export type Stop = { place: string; line: string; note: string; photo?: { src: string; alt: string; width: number; height: number } };
export const journey: Stop[] = [
  {
    place: 'Morningside Heights',
    line: 'Great careers and companies are not built in isolation.',
    note: 'Columbia in Tech is for the years after Columbia.',
  },
  {
    place: 'New York, 2017',
    line: 'It started as brunch.',
    note: 'A dozen friends compared notes on careers that rarely come with a ladder. Each of us invited friends, and they passed it on.',
  },
  {
    place: 'In between',
    line: 'Good people to know.',
    note: 'Founders, operators, and investors who trade honest advice and introductions.',
  },
  {
    place: 'San Francisco',
    line: 'Now we’re on both coasts.',
    note: 'Dinners, reunions, and hikes in New York and the Bay, with alumni in cities around the world.',
  },
  {
    place: 'What’s next',
    line: 'What will you build?',
    note: 'You will find people here who can help.',
  },
];

/** About, below the flight. */
export const aboutPage = {
  description: 'How Columbia in Tech started, what it does, and where it is going.',
  peopleLabel: 'People',
  peopleLine: 'Council, mentors, and speakers.',
  peopleNote: 'Some of the people who advise, mentor, and come to talk.',
  storiesLabel: 'In their words',
  photosLabel: 'From the archive',
  photosLine: 'Dinners, reunions, and hikes in New York and the Bay.',
  programsLabel: 'What we do',
  programsLine: 'Dinners, reunions, and hikes.',
  initiativesLabel: 'Initiatives',
  initiativesLine: 'A fellowship, grants, and a council.',
  teamLabel: 'Team',
  teamLine: 'Run entirely by volunteers.',
  partnersLabel: 'Partners',
};

/** Photographs of past events, for About. Empty until the team sends the archive; the section hides. */
export const photoArchive: { src: string; alt: string; width: number; height: number; caption?: string }[] = [];

/**
 * Page copy: headlines, row labels and the few short lines around the data.
 * A headline's `accent` is its ending phrase, set in the quieter color.
 * Facts, people and numbers stay in the exports below.
 */
export const pages = {
  home: {
    heroAccent: 'from New York to San Francisco.',
    glanceLabel: 'At a glance',
    // Pairs with `stats` by position: 2–4 words each.
    statLabels: ['On the monthly letter', 'At one reunion', 'Hsing Fellows', 'Pledged to grants'],
    roomLabel: `In the room since ${site.founded}`,
    roomNote: 'Our council, Hsing Fellowship mentors, and past speakers.',
    companiesLabel: 'Where members work',
    originLabel: 'How it started',
    dinnerLabel: 'A speaker dinner',
    dinner:
      'About fifteen seats and one guest: a founder, operator, or investor. There is no panel. The table is small so that people can speak candidly.',
    speakersLead: 'Past speakers include',
    eventsLink: 'See all our events',
    partnersLabel: 'With',
    joinLabel: 'Join',
    joinAccent: "you’re in.",
  },
  membership: {
    label: 'Membership',
    description: 'What members of Columbia in Tech get, who can join, and how to sign up.',
    title: 'Join Columbia in Tech.',
    accent: 'in Tech.',
    whoLabel: 'Who can join',
    whoLead: 'Undergraduate alumni of',
    gradPrompt: 'Graduate alumni?',
    gradLink: 'Write to us',
    getLabel: 'What you get',
    joinLabel: 'Sign up',
    helpLabel: 'Help',
    helpPrompt: 'Want to help?',
    volunteer: 'Volunteer',
    partner: 'partner with us',
  },
  initiatives: {
    label: 'Initiatives',
    description: 'Speaker dinners, reunions, the Distinguished Alumni Council, the Hsing Fellowship, and CIT Grants.',
    title: 'Dinners, grants, and a fellowship.',
    accent: 'and a fellowship.',
    fellowship: {
      label: 'Hsing Fellowship',
      numbers: ['Fellows', 'Speakers', 'Dinners'],
      cohort: (years: string) => `Cohort 0, ${years}`,
      cta: 'Express interest',
      mentorsLabel: 'Mentors',
      inMemory: 'In memory of',
    },
    grants: { label: 'CIT Grants', cta: 'Send a proposal', subject: 'CIT Grant proposal' },
    council: { label: 'Alumni Council' },
    events: { label: 'Events' },
    other: { label: 'Also' },
    archive: { label: 'Past speakers' },
  },
  about: {
    label: 'About',
    accent: 'not built in isolation.',
    teamLabel: 'Run by',
    partnersLabel: 'With',
    partnersCta: 'Partner with us',
    whereLabel: 'Where',
    storiesLabel: 'In their words',
  },
  notFound: { label: 'Not found', title: 'Lost?', line: 'No page here.' },
};

/**
 * TODO(team): set `action`. Until then every Join on the site ends in an email
 * draft, not a sign-up (README, Open items).
 *
 * Sign-up. `action` is the endpoint the join form posts to (e.g. the MailerLite
 * embedded-form URL). While it is null the form falls back to composing an
 * email to the team, so the flow still works end to end.
 */
export const signup = {
  action: null as string | null,
  schools: ['Columbia College', 'Engineering (SEAS)', 'General Studies', 'Barnard'],
  cities: ['New York', 'San Francisco Bay Area', 'Elsewhere'],
};

export type Stat = { value: number; suffix?: string; prefix?: string; label: string };

/** Community at a glance. Real figures only. */
export const stats: Stat[] = [
  { value: 2500, suffix: '+', label: 'Alumni on the monthly letter' },
  { value: 150, suffix: '+', label: 'Alumni at a single reunion' },
  { value: 12, label: 'Hsing Fellows in the first cohort' },
  { value: 100000, prefix: '$', suffix: '+', label: 'Pledged to CIT Grants over ten years' },
];

/** Where members and council work. The home page shows each one's logo (companyLogos); text surfaces use the name. */
export const memberCompanies = [
  'Perplexity',
  'Anthropic',
  'Kleiner Perkins',
  'Plaid',
  'Cash App',
  'Twilio',
  'ThoughtSpot',
  'Alation',
  'Merge',
  'Modern Treasury',
  'Lime',
  'Omada Health',
  'Square',
  'Bain Capital Ventures',
  'NVIDIA',
  'LinkedIn',
  'YouTube',
  'Lyft',
];

/**
 * Each company's own logo (public/logos/), by name: cropped to its edges and
 * set in the heading ink. Width and height are the file's viewBox. A company
 * not listed here is shown as its name.
 */
export const companyLogos: Record<string, Logo> = {
  Perplexity: { src: '/logos/perplexity.svg', width: 512, height: 110.82 },
  Anthropic: { src: '/logos/anthropic.svg', width: 512, height: 57.49 },
  'Kleiner Perkins': { src: '/logos/kleiner-perkins.svg', width: 207.94, height: 19 },
  Plaid: { src: '/logos/plaid.svg', width: 76.51, height: 28 },
  'Cash App': { src: '/logos/cash-app.svg', width: 897.4, height: 210 },
  Twilio: { src: '/logos/twilio.svg', width: 512, height: 154.03 },
  ThoughtSpot: { src: '/logos/thoughtspot.svg', width: 209, height: 33 },
  Alation: { src: '/logos/alation.svg', width: 100.44, height: 23 },
  Merge: { src: '/logos/merge.svg', width: 126.06, height: 26.03 },
  'Modern Treasury': { src: '/logos/modern-treasury.svg', width: 228.81, height: 20 },
  Lime: { src: '/logos/lime.svg', width: 1427.2, height: 516.2 },
  'Omada Health': { src: '/logos/omada-health.svg', width: 170.1, height: 40 },
  Square: { src: '/logos/square.svg', width: 18103.61, height: 4538.22 },
  'Bain Capital Ventures': { src: '/logos/bain-capital-ventures.svg', width: 86.17, height: 31.31 },
  NVIDIA: { src: '/logos/nvidia.svg', width: 512, height: 97.22 },
  LinkedIn: { src: '/logos/linkedin.svg', width: 512, height: 128 },
  YouTube: { src: '/logos/youtube.svg', width: 512, height: 114.5 },
  Lyft: { src: '/logos/lyft.svg', width: 26, height: 17.56 },
};

export const membership = {
  intro:
    'If you work in tech and were an undergraduate at Columbia College, SEAS, General Studies, or Barnard, the letter, the chapters, and the events are yours.',
  note: "No application. If you’re eligible, you’re in.",
  eligible: [
    { school: 'Columbia College', code: 'CC' },
    { school: 'Fu Foundation School of Engineering & Applied Science', code: 'SEAS' },
    { school: 'School of General Studies', code: 'GS' },
    { school: 'Barnard College', code: 'BC' },
  ],
  includes: [
    { title: 'The monthly letter', body: 'One email a month: community news, upcoming events, and career opportunities.' },
    { title: 'Invitations', body: 'Speaker dinners, reunions, and programs. Members hear first.' },
    { title: 'Regional chapters', body: 'Anchored in New York and San Francisco, with alumni gathering in cities beyond.' },
    { title: 'Early access', body: 'First look at new initiatives, fellowships, and grants.' },
  ],
};

export type Person = { name: string; role?: string; org?: string; cls?: string; href?: string };

export const fellowship = {
  name: 'Hsing Fellowship',
  long: 'Hsing Fellowship for Young Alumni in Tech',
  summary:
    'A year-long fellowship for alumni in their first three years in technology. A small cohort, mentored by senior alumni across every path in tech.',
  structure: [
    'A kickoff Community Day',
    'Four dinners with alumni guests, about one every six weeks',
    'Casual gatherings between: happy hours, picnics, potlucks',
    'A closing Commencement Day',
  ],
  eligibility:
    'First three years working in tech and within four years of graduating. Based in New York or San Francisco. Rolling recruitment.',
  cohort0: { years: '2024–25', fellows: 12, speakers: 13, dinners: 4 },
  interestForm:
    'https://docs.google.com/forms/d/e/1FAIpQLSd0-LiXXZx0YUrOZfi0WEcWwOk91E6eQFXym7IZgEcpMlSiSA/viewform',
  namesake: {
    name: 'Peter Hsing',
    cls: "SEAS ’90",
    href: 'https://entrepreneurship.engineering.columbia.edu/about/profile/peter-hsing-in-memoriam/',
  },
  mentors: [
    { name: 'Alaz Sengul & Martin Hunt', role: 'Co-Founders', org: 'Garage' },
    { name: 'Angela McNeal', role: 'Founder', org: 'Thread AI', href: 'https://www.linkedin.com/in/angelamcneal/' },
    { name: 'Brian Wu', role: 'VP of AI/ML', org: 'GGWP', href: 'https://www.linkedin.com/in/brian-wu-31a99738/' },
    { name: 'Dan Schlosser', role: 'Co-Founder', org: 'Ambrook', href: 'https://www.linkedin.com/in/danrschlosser/' },
    { name: 'Harry Lee', role: 'PhD', org: 'Columbia', href: 'https://www.linkedin.com/in/harryhlee/' },
    { name: 'Hyonjee Joo', role: 'Member of Technical Staff', org: 'Anthropic', href: 'https://www.linkedin.com/in/hyonjeejoo/' },
    { name: 'Ian Zapolsky', role: 'Head of Product', org: 'Check', href: 'https://www.linkedin.com/in/ianzapolsky/' },
    { name: 'Jillian Ross', role: 'PhD', org: 'MIT CSAIL', href: 'https://www.linkedin.com/in/ross-jillian/' },
    { name: 'Justin Zhao', role: 'Former Senior Research Engineer', org: 'Google', href: 'https://www.linkedin.com/in/justin-zhao/' },
    { name: 'Keren Baruch', role: 'Director of Product', org: 'LinkedIn', href: 'https://www.linkedin.com/in/kerenbaruch/' },
    { name: 'Michael Retchin', role: 'Founder', org: 'Scale Medicine', href: 'https://www.linkedin.com/in/retchin/' },
    { name: 'Yoon-Ji Nam', role: 'Head of Consumer Growth', org: 'Loyal', href: 'https://www.linkedin.com/in/yoonji-nam/' },
  ] as Person[],
};

export const grants = {
  pledge: '$100,000+ over ten years',
  summary:
    'Our organizing team has pledged $100,000+ over the next ten years to fund alumni- and student-led initiatives advancing the Columbia community in technology.',
  areas: [
    'Career placement',
    'Peer & senior mentorship',
    'Value-add syndicate',
    'Alumni recognition',
    'Tech beyond software',
    'Academia & industry',
  ],
  howToApply:
    'Email the team with background on you or your organization, the initiative, and an estimate of the cost you would like covered. Funding can be a donation to a non-profit or in-kind.',
};

export const council = {
  summary:
    'A tenured board of senior alumni. They act as sounding boards, make introductions, host, and speak.',
  year: 2024,
  members: [
    { name: 'Dmitry Shevelenko', role: 'Chief Business Officer', org: 'Perplexity', cls: "CC ’08" },
    { name: 'Satyen Sangani', role: 'Co-Founder & CEO', org: 'Alation', cls: "CC ’97" },
    { name: 'Mohit Daswani', role: 'CFO', org: 'SimplePractice', cls: "CC ’95" },
    { name: 'Sejal Patel Daswani', role: 'Former CPO', org: 'Iterable', cls: "CC ’95" },
    { name: 'Aditya Naganath', role: 'Partner', org: 'Kleiner Perkins', cls: "SEAS ’15" },
    { name: 'Isaac Silverman', role: 'CEO', org: 'Daydream', cls: "CC ’09" },
    { name: 'Ben Shen', role: 'Head of Financial Services & Loyalty Products', org: 'Coinbase', cls: "SEAS ’10" },
    { name: 'Nirav Chheda', role: 'Co-Founder & CEO', org: 'Bambi', cls: "CC ’11" },
    { name: 'Grace Kim', role: 'Go-to-Market, AI Natives', org: 'Fireworks', cls: "CC ’15" },
    { name: 'Mike Donohue', role: 'CRO', org: 'Maven AGI', cls: "CC ’13" },
    { name: 'Eva Sasson', role: 'Developer Marketing', org: 'OpenAI', cls: "BC ’14" },
  ] as Person[],
};

export const otherInitiatives = [
  {
    name: 'Alumni Office Hours',
    body: '1:1 and small-group time with alumni for anyone weighing a career move, building a project, or entering tech from an under-represented background. Run with CORE, the Columbia Organization of Rising Entrepreneurs.',
  },
  {
    name: 'Q&As',
    body: 'Conversations with alumni about what they are building, shared with members in the monthly letter. Past guests include Rob Broderick and Chloe Shih.',
  },
];

/** Small scenes for the pages under the big pictures (public/scenes/, made by scripts/render/). */
export const cuts = {
  planet: { src: '/scenes/planet.webp', width: 960, height: 960 },
  dinner: { src: '/scenes/dinner.webp', width: 960, height: 655 },
  reunion: { src: '/scenes/reunion.webp', width: 960, height: 654 },
  hike: { src: '/scenes/hike.webp', width: 960, height: 680 },
  talk: { src: '/scenes/talk.webp', width: 960, height: 397 },
  come: { src: '/scenes/come.webp', width: 960, height: 506 },
};

export const eventFormats = [
  {
    name: 'Speaker Dinners',
    cut: cuts.dinner,
    meta: '~15 seats',
    body: 'One founder, operator, or investor and a table of alumni, in person or virtual. There is no panel, and the table is small so that people can speak candidly.',
  },
  {
    name: 'Spring & Summer Reunions',
    cut: cuts.reunion,
    meta: 'Annual',
    body: 'Our largest gatherings, held in late July or early August. More than 150 alumni have come to a single one.',
  },
  {
    name: 'Summer Hike',
    cut: cuts.hike,
    meta: 'Annual',
    body: 'An outdoor tradition. Past trips to Yosemite, Tahoe, and Mission Peak.',
  },
  {
    name: 'Talks & Socials',
    cut: cuts.talk,
    meta: 'Year-round',
    body: 'Themed panels like Paths to Engineering Leadership and Distinguished Alumni in Fintech, plus improv nights and happy hours in NYC and the Bay.',
  },
];

/** Past speakers. Rendered as the archive until dated events are collected. */
export const pastSpeakers: Person[] = [
  { name: 'Wayne Ting', role: 'CEO', org: 'Lime', cls: "CC ’06" },
  { name: 'Sean Duffy', role: 'Co-Founder & CEO', org: 'Omada Health', cls: "CC ’06" },
  { name: 'Jean-Denis Greze', role: 'Head of Engineering', org: 'Plaid', cls: "SEAS ’00" },
  { name: 'Shensi Ding', role: 'Co-Founder & CEO', org: 'Merge', cls: "SEAS ’15" },
  { name: 'Gil Feig', role: 'Co-Founder & CTO', org: 'Merge', cls: "SEAS ’15" },
  { name: 'Sam Aarons', role: 'Co-Founder & CTO', org: 'Modern Treasury', cls: "SEAS ’13" },
  { name: 'Shruti Van Dyke Gandhi', role: 'General Partner', org: 'Array Ventures', cls: 'SEAS' },
];

/**
 * Portraits for the home page's room, by name, from each person's LinkedIn
 * photo (public/people/, 320px). Anyone not listed is left out of the room.
 */
export const portraits: Record<string, string> = {
  'Dmitry Shevelenko': '/people/dmitry-shevelenko.jpg',
  'Satyen Sangani': '/people/satyen-sangani.jpg',
  'Mohit Daswani': '/people/mohit-daswani.jpg',
  'Sejal Patel Daswani': '/people/sejal-patel-daswani.jpg',
  'Aditya Naganath': '/people/aditya-naganath.jpg',
  'Isaac Silverman': '/people/isaac-silverman.jpg',
  'Ben Shen': '/people/ben-shen.jpg',
  'Nirav Chheda': '/people/nirav-chheda.jpg',
  'Grace Kim': '/people/grace-kim.jpg',
  'Mike Donohue': '/people/mike-donohue.jpg',
  'Eva Sasson': '/people/eva-sasson.jpg',
  'Angela McNeal': '/people/angela-mcneal.jpg',
  'Brian Wu': '/people/brian-wu.jpg',
  'Dan Schlosser': '/people/dan-schlosser.jpg',
  'Harry Lee': '/people/harry-lee.jpg',
  'Hyonjee Joo': '/people/hyonjee-joo.jpg',
  'Ian Zapolsky': '/people/ian-zapolsky.jpg',
  'Jillian Ross': '/people/jillian-ross.jpg',
  'Justin Zhao': '/people/justin-zhao.jpg',
  'Keren Baruch': '/people/keren-baruch.jpg',
  'Michael Retchin': '/people/michael-retchin.jpg',
  'Yoon-Ji Nam': '/people/yoon-ji-nam.jpg',
  'Wayne Ting': '/people/wayne-ting.jpg',
  'Sean Duffy': '/people/sean-duffy.jpg',
  'Jean-Denis Greze': '/people/jean-denis-greze.jpg',
  'Shensi Ding': '/people/shensi-ding.jpg',
  'Gil Feig': '/people/gil-feig.jpg',
  'Sam Aarons': '/people/sam-aarons.jpg',
  'Shruti Van Dyke Gandhi': '/people/shruti-van-dyke-gandhi.jpg',
};

/** Dated past events. Empty until collected; the archive falls back to speakers. */
export const pastEvents: { name: string; date: string; city: string; note?: string }[] = [];

/** Success stories. Empty until the team collects three or four; section hides. */
export const stories: { quote: string; name: string; cls: string; role: string }[] = [];

export const about = {
  mission: {
    headline: 'Great careers and companies are not built in isolation.',
    body: [
      'Columbia in Tech is for the years after Columbia. It keeps alumni in touch as their careers move between companies, roles, and cities.',
      "We are founders, operators, and investors who give each other candid advice, warm introductions, and lucky meetings arranged on purpose. What one of us learns at work, the rest of us get to hear about.",
    ],
  },
  vision:
    "We want Columbia to be known for its people in technology: alumni who build companies, back them, and lead the institutions that shape the industry.",
  origin:
    'Columbia in Tech started in 2017 as a brunch of a dozen friends comparing notes on careers that rarely come with a ladder. Each of us invited friends, they passed it on, and the brunch became a community run entirely by volunteers.',
  team: [
    { name: 'Kevin Zhang', role: 'Partner', org: 'Bain Capital Ventures', cls: "CC ’14" },
    { name: 'Irene Koo', role: 'Product Manager', org: 'Apollo.io', cls: "CC ’20" },
    { name: 'Angela Liu', role: 'Investor', org: 'Bain Capital Ventures', cls: "CC ’21" },
    { name: 'Hadley Callaway', role: 'Software Engineer', org: 'Doppel', cls: "CC ’21" },
    { name: 'Samuel Fu', cls: "CC ’21" },
    { name: 'Tamar Vidra', cls: "CC ’22" },
    { name: 'Amesh Sarecha', role: 'Founder', org: 'Sprowt', cls: "CC ’22" },
    { name: 'Maya Sundar', role: 'Student Fellow', cls: "CC ’24" },
  ] as Person[],
  partners: [
    // `home`: also named on the home page, in one quiet line (Bao, Dec 2026).
    { name: 'Bain Capital Ventures', short: 'BCV', home: true },
    { name: 'Wilson Sonsini', short: 'WSGR', home: true },
    { name: 'Columbia College Alumni Association', short: 'CCAA', home: true },
    { name: 'Columbia Engineering', short: 'SEAS', home: true },
    { name: 'CORE', short: 'CORE', home: false },
  ],
  geography: {
    headline: 'Anchored in New York and San Francisco.',
    body: 'With alumni in cities around the world. Join from anywhere.',
  },
};

/** The hero's world: a lion with the run of the two cities. */
export const heroGame = {
  sound: 'Sound on/off',
  enter: 'Walk New York and San Francisco',
  leave: 'Back to the page (Esc)',
  /** The keys, shown until each is used (Hud.tsx). */
  keys: {
    run: { key: 'WASD', does: 'Run' },
    sprint: { key: 'Shift', does: 'Sprint' },
    pounce: { key: 'Space', does: 'Pounce' },
    roar: { key: 'E', does: 'Roar' },
    greet: { key: 'F', does: 'Say hello' },
    swipe: { key: 'Click', does: 'Swipe' },
    dodge: { key: 'Q', does: 'Dodge' },
  },
  steer: 'Hold and drag to run',
  /** The touch button near somebody (otherwise it says Swipe). */
  touchGreet: 'Hello',
};

export type City = { name: string; lat: number; lon: number; anchor?: boolean };

/**
 * Cities on the geography map. Anchors are real chapters; nodes are where
 * alumni build. No member counts until real data exists, so markers carry no
 * size claim.
 */
export const cities: City[] = [
  { name: 'New York', lat: 40.71, lon: -74.01, anchor: true },
  { name: 'San Francisco', lat: 37.77, lon: -122.42, anchor: true },
  { name: 'Boston', lat: 42.36, lon: -71.06 },
  { name: 'Seattle', lat: 47.61, lon: -122.33 },
  { name: 'Los Angeles', lat: 34.05, lon: -118.24 },
  { name: 'Austin', lat: 30.27, lon: -97.74 },
  { name: 'Washington, D.C.', lat: 38.91, lon: -77.04 },
  { name: 'London', lat: 51.51, lon: -0.13 },
  { name: 'Tel Aviv', lat: 32.09, lon: 34.78 },
  { name: 'Singapore', lat: 1.35, lon: 103.82 },
  { name: 'Hong Kong', lat: 22.32, lon: 114.17 },
  { name: 'Seoul', lat: 37.57, lon: 126.98 },
];
