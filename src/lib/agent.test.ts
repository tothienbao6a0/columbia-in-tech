import { describe, expect, it } from 'vitest';
import * as data from '../data/site';
import {
  SITE_JSON_SCHEMA_VERSION,
  absUrl,
  buildSiteJson,
  formatPerson,
  formatStat,
  renderLlmsTxt,
  type SiteData,
} from './agent';

describe('formatStat', () => {
  it('keeps four-digit values ungrouped and groups large ones', () => {
    expect(formatStat({ value: 2500, suffix: '+', label: '' })).toBe('2500+');
    expect(formatStat({ value: 2017, label: '' })).toBe('2017');
    expect(formatStat({ value: 100000, prefix: '$', suffix: '+', label: '' })).toBe('$100,000+');
  });
});

describe('formatPerson', () => {
  it('omits missing fields without stray separators', () => {
    expect(formatPerson({ name: 'A', cls: "CC '21" })).toBe("A (CC '21)");
    expect(formatPerson({ name: 'A', role: 'CEO', org: 'X' })).toBe('A, CEO, X');
  });
});

describe('absUrl', () => {
  it('keeps the fragment', () => {
    expect(absUrl('https://www.columbiaintech.com', '/about#fellowship')).toBe(
      'https://www.columbiaintech.com/about#fellowship',
    );
  });
});

describe('renderLlmsTxt', () => {
  const txt = renderLlmsTxt(data);

  it('follows the llms.txt shape: H1, then a blockquote summary', () => {
    const lines = txt.split('\n');
    expect(lines[0]).toBe(`# ${data.site.name}`);
    expect(lines[1]).toBe('');
    expect(lines[2]).toBe(`> ${data.site.description}`);
    expect(txt.endsWith('\n')).toBe(true);
    expect(txt.endsWith('\n\n')).toBe(false);
  });

  it('links pages with absolute URLs', () => {
    expect(txt).toContain('(https://www.columbiaintech.com/#join)');
    expect(txt).toContain('(https://www.columbiaintech.com/about#fellowship)');
    expect(txt).toContain('(https://www.columbiaintech.com/site.json)');
  });

  it('points each section at the page that renders it', () => {
    // Programs and the council are on /about.
    expect(txt).toContain('(https://www.columbiaintech.com/about#council)');
    const aboutLine = txt.split('\n').find((l) => l.startsWith('- [About]'));
    expect(aboutLine).toBeDefined();
    expect(aboutLine).not.toMatch(/council/i);
  });

  it('carries the facts: eligibility, programs, council, team, contact', () => {
    for (const e of data.membership.eligible) expect(txt).toContain(e.school);
    expect(txt).toContain(data.fellowship.eligibility);
    expect(txt).toContain('## Programs: CIT Grants');
    expect(txt).toContain(formatPerson(data.council.members[0]!));
    expect(txt).toContain(formatPerson(data.about.team[0]!));
    expect(txt).toContain(`Email: ${data.site.email}`);
  });

  it('drops sections whose list is empty instead of printing a bare heading', () => {
    const empty: SiteData = {
      ...data,
      council: { ...data.council, members: [] },
      about: { ...data.about, team: [] },
      pastEvents: [],
      stories: [{ quote: 'Q', name: 'N', cls: "CC '10", role: 'R' }],
    };
    const t = renderLlmsTxt(empty);
    expect(t).not.toContain('## Council');
    expect(t).not.toContain('## Team');
    expect(t).not.toContain('## Past events');
    expect(t).toContain('## Member stories');
  });
});

describe('buildSiteJson', () => {
  const json = buildSiteJson(data);

  it('versions the schema and round-trips through JSON', () => {
    expect(json.schemaVersion).toBe(SITE_JSON_SCHEMA_VERSION);
    expect(JSON.parse(JSON.stringify(json))).toEqual(json);
  });

  it('gives the kinds of event in words, not the pictures the pages draw of them', () => {
    for (const f of json.events.formats) expect(Object.keys(f)).toEqual(['name', 'meta', 'body']);
  });

  it('exposes the same facts as llms.txt', () => {
    expect(json.contact.email).toBe(data.site.email);
    expect(json.links.fellowship).toBe('https://www.columbiaintech.com/about#fellowship');
    expect(json.membership.eligible).toHaveLength(data.membership.eligible.length);
    expect(json.council.members).toEqual(data.council.members);
    expect(json.team).toEqual(data.about.team);
    for (const s of json.stats) expect(s.display).toBe(formatStat(s));
  });
});
