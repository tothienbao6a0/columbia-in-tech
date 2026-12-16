/**
 * Every word and number on the site lives here. Pages render this; they do not
 * hard-code copy. Sources: the current columbiaintech.com (Dec 2026), the
 * "CIT Brand | Working Doc v2" proposed copy, and Irene & Hadley's mockup.
 *
 * Rule: no invented numbers. A stat, quote or person goes in only when it is
 * real. Empty lists hide their section.
 */

export const site = {
  name: 'Columbia in Tech',
  short: 'CIT',
  url: 'https://www.columbiaintech.com',
  email: 'team@columbiaintech.com',
  tagline: "Where Columbia’s sharpest minds in tech converge to define what’s next.",
  description:
    'Columbia in Tech is a community of Columbia founders, operators, and investors in technology. Open to undergraduate alumni of Columbia College, SEAS, General Studies, and Barnard.',
  disclaimer:
    'Columbia in Tech is an alumni volunteer-led effort. It is not an official program and has no legal affiliation with Columbia University.',
  founded: 2017,
  social: [] as { label: string; href: string }[],
};

export const nav = [
  { label: 'Membership', href: '/membership' },
  { label: 'Initiatives', href: '/initiatives' },
  { label: 'About', href: '/about' },
];

/**
 * Page copy: headlines, row labels and the few short lines around the data.
 * A headline's `accent` is its ending phrase, set in the quieter color.
 * Facts, people and numbers stay in the exports below.
 */
export const pages = {
  home: {
    heroAccent: "what’s next.",
    introLabel: 'Who we are',
    glanceLabel: 'At a glance',
    // Pairs with `stats` by position: 2–4 words each.
    statLabels: ['On the letter', 'At one reunion', 'Hsing Fellows', 'Pledged to grants'],
    roomLabel: 'Who’s in the room',
    roomLine: 'Founders, operators and investors who come back for the classes after them.',
    roomNote: 'Our council, Hsing Fellowship mentors and past speakers.',
    companiesLabel: 'Where members lead',
    joinLabel: 'Join',
    joinAccent: "you’re in.",
  },
  membership: {
    label: 'Membership',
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
    title: "Programs for what’s next.",
    accent: "what’s next.",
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
    archive: { label: 'At the table' },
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
 * Plates: views rendered from the hero's own world of Morningside Heights.
 * Alt text names the real places they show.
 */
export const art = {
  lowSteps: 'The steps of Low Library, Alma Mater at their centre and students sitting in the sun, drawn in ink.',
  parkStairs: 'The stairs climbing Morningside Park, framed by two trees, drawn in ink on a curving planet.',
  cathedral: 'The west front of the Cathedral of St. John the Divine, its rose window at the centre, drawn in ink on a curving planet.',
  stairs: 'The stairs of Morningside Park among trees, drawn small on a curving planet.',
};

/**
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

/** Where members and council lead. Rendered as type, not trademark logos. */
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

export const membership = {
  intro:
    'We welcome undergraduate alumni of Columbia College, SEAS, General Studies, and Barnard driving technology and innovation to join our community platforms, regional chapters, and flagship events.',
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
    { title: 'Regional chapters', body: 'Anchored in New York and San Francisco, with nodes wherever alumni are building.' },
    { title: 'Early access', body: 'First look at new initiatives, fellowships, and grants.' },
  ],
};

export type Person = { name: string; role?: string; org?: string; cls?: string; href?: string };

export const fellowship = {
  name: 'Hsing Fellowship',
  long: 'Hsing Fellowship for Young Alumni in Tech',
  summary:
    'A year-long fellowship for recent graduates in their first three years in technology. A small, carefully curated cohort, mentored by senior alumni across every path in tech.',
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
    'Our organizing team has pledged $100,000+ over the next ten years to fund student- and alumni-led initiatives advancing the Columbia community in technology.',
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
    'A tenured board drawn from all four undergraduate schools. Sounding boards, connectors, hosts, and speakers who keep every class connected to the ones before it.',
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
    body: '1:1 and small-group time with alumni for anyone building a project, weighing a career move, or entering tech from an under-represented background. Run with CORE, the Columbia Organization of Rising Entrepreneurs.',
  },
  {
    name: 'Q&As',
    body: 'Conversations with alumni building at the frontier, shared with members in the monthly letter. Past guests include Rob Broderick and Chloe Shih.',
  },
];

export const eventFormats = [
  {
    name: 'Speaker Dinners',
    meta: '~15 seats',
    body: 'One founder, operator, or investor and a table of alumni. In person or virtual. Built for candor, not panels.',
  },
  {
    name: 'Spring & Summer Reunions',
    meta: 'Annual',
    body: 'Our largest gatherings, late July or early August, with Bay Area summer interns welcome. Over 135 alumni came in 2019.',
  },
  {
    name: 'Summer Hike',
    meta: 'Annual',
    body: 'An outdoor tradition. Past trips to Yosemite, Tahoe, and Mission Peak.',
  },
  {
    name: 'Talks & Socials',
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
      'Our university shapes extraordinary thinkers. Columbia in Tech is the connective tissue that amplifies our reach and impact, beyond our four years at Morningside Heights.',
      "Columbia in Tech is a community of founders, operators, and investors. We champion a culture of entrepreneurship and generosity across our alumni ecosystem. Lions come together to share candid counsel, engineer serendipity, and compound each other’s success.",
    ],
  },
  vision:
    "A world that recognizes Columbia at the forefront of technology, propelled by alumni who build and invest in category-defining companies and lead the industry’s most consequential institutions.",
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
    { name: 'Bain Capital Ventures', short: 'BCV' },
    { name: 'Wilson Sonsini', short: 'WSGR' },
    { name: 'Columbia College Alumni Association', short: 'CCAA' },
    { name: 'Columbia Engineering', short: 'SEAS' },
    { name: 'CORE', short: 'CORE' },
  ],
  geography: {
    headline: 'Anchored in New York and San Francisco.',
    body: 'With local nodes of alumni building across the globe. Join from anywhere.',
  },
};

/** The hero's little game: a lion carries alumni letters home to Columbia. */
export const heroGame = {
  sound: 'Sound on/off',
  enter: 'Walk Morningside',
  leave: 'Back to the page (Esc)',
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
