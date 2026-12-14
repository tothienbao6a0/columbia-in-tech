/** Pure helpers for showing people. No DOM. */
import type { Person } from '../data/site';

/** "Chief Business Officer, Perplexity"; either half alone; "" when neither. */
export function personLine(p: Pick<Person, 'role' | 'org'>): string {
  return [p.role, p.org].filter(Boolean).join(', ');
}

/** Keep a short phrase on one line: "SEAS ’15" never breaks between its parts. */
export function unbroken(text: string): string {
  return text.replace(/\s+/g, '\u00a0');
}
