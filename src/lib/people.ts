/** Pure helpers for showing people. No DOM. */
import type { Person } from '../data/site';

/** "Chief Business Officer, Perplexity"; either half alone; "" when neither. */
export function personLine(p: Pick<Person, 'role' | 'org'>): string {
  return [p.role, p.org].filter(Boolean).join(', ');
}
