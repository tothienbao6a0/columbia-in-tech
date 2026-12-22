/** Pure helpers for showing people. No DOM. */
import type { Person } from '../data/site';
import { listPhrase } from './home-copy';

/** "Chief Business Officer, Perplexity"; either half alone; "" when neither. */
export function personLine(p: Pick<Person, 'role' | 'org'>): string {
  return [p.role, p.org].filter(Boolean).join(', ');
}

/** Keep a short phrase on one line: "SEAS ’15" never breaks between its parts. */
export function unbroken(text: string): string {
  return text.replace(/\s+/g, '\u00a0');
}

/**
 * People in one sentence, by where they work: "A of X, and B and C of Y".
 * People at the same company are named together; anyone without one is left out.
 */
export function namesByOrg(people: Person[]): string {
  const orgs = new Map<string, string[]>();
  for (const { name, org } of people) if (org) orgs.set(org, [...(orgs.get(org) ?? []), name]);
  return listPhrase([...orgs].map(([org, names]) => `${listPhrase(names)} of ${org}`));
}

/** A person with a portrait to show. */
export type Face = Person & { photo: string };

/**
 * The faces for the home page's room: every group's people who have a
 * portrait, each name once, dealt round-robin so the groups mix instead of
 * arriving as blocks (council, then mentors, then speakers).
 */
export function room(groups: Person[][], portraits: Record<string, string>): Face[] {
  const queues = groups.map((g) => g.filter((p) => portraits[p.name]));
  const seen = new Set<string>();
  const faces: Face[] = [];
  for (let i = 0; queues.some((q) => i < q.length); i++) {
    for (const q of queues) {
      const p = q[i];
      if (!p || seen.has(p.name)) continue;
      seen.add(p.name);
      faces.push({ ...p, photo: portraits[p.name] });
    }
  }
  return faces;
}
