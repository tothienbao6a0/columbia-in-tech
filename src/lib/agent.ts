/**
 * Agent-facing renderings of the site: /llms.txt (llmstxt.org convention) and
 * /site.json. Pure functions of the data module so they can be tested without
 * Astro; the endpoints in src/pages only call these.
 *
 * Same rule as the pages: render only what is in src/data/site.ts. An empty
 * list drops its section rather than printing a heading with nothing under it.
 */
import type * as SiteModule from '../data/site';

export type SiteData = Pick<
  typeof SiteModule,
  | 'site'
  | 'stats'
  | 'memberCompanies'
  | 'membership'
  | 'fellowship'
  | 'grants'
  | 'council'
  | 'otherInitiatives'
  | 'eventFormats'
  | 'pastSpeakers'
  | 'pastEvents'
  | 'stories'
  | 'about'
>;

type Person = SiteModule.Person;
type Stat = SiteModule.Stat;

/** Bump when a field in site.json is renamed or removed (additions are fine). */
export const SITE_JSON_SCHEMA_VERSION = 1;

/** Absolute URL for a site path, e.g. `/initiatives#fellowship`. */
export function absUrl(base: string, path: string): string {
  return new URL(path, base).href;
}

/** `2500` + `+` → `2500+`; `100000` → `$100,000+`. Four-digit values (years) stay ungrouped. */
export function formatStat(stat: Stat): string {
  const n = stat.value >= 10000 ? stat.value.toLocaleString('en-US') : String(stat.value);
  return `${stat.prefix ?? ''}${n}${stat.suffix ?? ''}`;
}

/** `Dmitry Shevelenko (CC '08), Chief Business Officer, Perplexity` */
export function formatPerson(p: Person): string {
  const name = p.cls ? `${p.name} (${p.cls})` : p.name;
  return [name, p.role, p.org].filter(Boolean).join(', ');
}

function personLine(p: Person): string {
  return p.href ? `- [${formatPerson(p)}](${p.href})` : `- ${formatPerson(p)}`;
}

function section(title: string, lines: string[]): string[] {
  return lines.length ? [`## ${title}`, '', ...lines, ''] : [];
}

export function renderLlmsTxt(data: SiteData): string {
  const { site, membership, fellowship, grants, council, about } = data;
  const u = (path: string) => absUrl(site.url, path);
  const join = u('/membership#join');

  const out: string[] = [
    `# ${site.name}`,
    '',
    `> ${site.description}`,
    '',
    site.tagline,
    '',
    `Founded ${site.founded}. ${site.disclaimer}`,
    '',
  ];

  out.push(
    ...section('Pages', [
      `- [Home](${u('/')}): who is in the community, how it started, a speaker dinner, the community at a glance`,
      `- [Membership](${u('/membership')}): eligibility, what members get, how to join`,
      `- [Join](${join}): sign up for the monthly letter and invitations`,
      `- [Hsing Fellowship](${u('/initiatives#fellowship')}): ${fellowship.long}`,
      `- [CIT Grants](${u('/initiatives#grants')}): funding for alumni- and student-led initiatives`,
      `- [Council](${u('/initiatives#council')}): the Distinguished Alumni Council`,
      `- [Events](${u('/initiatives#events')}): speaker dinners, reunions, talks`,
      `- [About](${u('/about')}): mission, vision, origin, team, partners, geography`,
      `- [Structured data](${u('/site.json')}): everything on this page as JSON`,
    ]),
  );

  out.push(
    ...section('Membership', [
      membership.intro,
      '',
      membership.note,
      '',
      'Eligible schools (undergraduate alumni):',
      '',
      ...membership.eligible.map((e) => `- ${e.school} (${e.code})`),
      '',
      'Members get:',
      '',
      ...membership.includes.map((i) => `- ${i.title}: ${i.body}`),
      '',
      `Join: ${join}`,
    ]),
  );

  out.push(...section('At a glance', data.stats.map((s) => `- ${formatStat(s)}: ${s.label}`)));

  const fellowshipLines = [
    fellowship.summary,
    '',
    `Eligibility: ${fellowship.eligibility}`,
    '',
    'Structure:',
    '',
    ...fellowship.structure.map((s) => `- ${s}`),
    '',
    `Cohort 0 (${fellowship.cohort0.years}): ${fellowship.cohort0.fellows} fellows, ${fellowship.cohort0.speakers} speakers, ${fellowship.cohort0.dinners} dinners.`,
    '',
    `Named for [${fellowship.namesake.name} (${fellowship.namesake.cls})](${fellowship.namesake.href}).`,
    '',
    `Interest form: ${fellowship.interestForm}`,
  ];
  if (fellowship.mentors.length) {
    fellowshipLines.push('', 'Mentors:', '', ...fellowship.mentors.map(personLine));
  }
  out.push(...section(`Programs: ${fellowship.name}`, fellowshipLines));

  out.push(
    ...section('Programs: CIT Grants', [
      grants.summary,
      '',
      'Focus areas:',
      '',
      ...grants.areas.map((a) => `- ${a}`),
      '',
      `How to apply: ${grants.howToApply} Email ${site.email}.`,
    ]),
  );

  out.push(
    ...section(
      'Programs: other initiatives',
      data.otherInitiatives.map((i) => `- ${i.name}: ${i.body}`),
    ),
  );
  out.push(
    ...section(
      'Events',
      data.eventFormats.map((e) => `- ${e.name} (${e.meta}): ${e.body}`),
    ),
  );
  out.push(...section('Past speakers', data.pastSpeakers.map(personLine)));
  out.push(
    ...section(
      'Past events',
      data.pastEvents.map((e) => `- ${e.name}, ${e.city}, ${e.date}${e.note ? `: ${e.note}` : ''}`),
    ),
  );

  if (council.members.length) {
    out.push(
      ...section(`Council (${council.year})`, [council.summary, '', ...council.members.map(personLine)]),
    );
  }

  out.push(
    ...section('About', [
      about.mission.headline,
      '',
      ...about.mission.body.flatMap((p) => [p, '']),
      `Vision: ${about.vision}`,
      '',
      `Origin: ${about.origin}`,
      '',
      `${about.geography.headline} ${about.geography.body}`,
    ]),
  );
  out.push(...section('Team', about.team.map(personLine)));
  out.push(...section('Partners', about.partners.map((p) => `- ${p.name} (${p.short})`)));
  out.push(...section('Member companies', data.memberCompanies.length ? [data.memberCompanies.join(', ')] : []));
  out.push(
    ...section(
      'Member stories',
      data.stories.map((s) => `- "${s.quote}" (${s.name}, ${s.cls}, ${s.role})`),
    ),
  );

  out.push(
    ...section('Contact', [
      `- Email: ${site.email}`,
      ...site.social.map((s) => `- ${s.label}: ${s.href}`),
    ]),
  );

  return out.join('\n').trimEnd() + '\n';
}

export function buildSiteJson(data: SiteData) {
  const { site } = data;
  const u = (path: string) => absUrl(site.url, path);
  return {
    schemaVersion: SITE_JSON_SCHEMA_VERSION,
    name: site.name,
    short: site.short,
    url: site.url,
    tagline: site.tagline,
    description: site.description,
    disclaimer: site.disclaimer,
    founded: site.founded,
    contact: { email: site.email, social: site.social },
    links: {
      home: u('/'),
      membership: u('/membership'),
      join: u('/membership#join'),
      fellowship: u('/initiatives#fellowship'),
      grants: u('/initiatives#grants'),
      council: u('/initiatives#council'),
      events: u('/initiatives#events'),
      about: u('/about'),
      llms: u('/llms.txt'),
    },
    stats: data.stats.map((s) => ({ ...s, display: formatStat(s) })),
    membership: data.membership,
    programs: {
      fellowship: data.fellowship,
      grants: data.grants,
      other: data.otherInitiatives,
    },
    events: {
      formats: data.eventFormats,
      pastSpeakers: data.pastSpeakers,
      past: data.pastEvents,
    },
    council: data.council,
    about: {
      mission: data.about.mission,
      vision: data.about.vision,
      origin: data.about.origin,
      geography: data.about.geography,
    },
    team: data.about.team,
    partners: data.about.partners,
    memberCompanies: data.memberCompanies,
    stories: data.stories,
  };
}
