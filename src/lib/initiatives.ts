/** Pure helpers for the Initiatives page. No DOM, no I/O. */

export type PastEvent = { name: string; date: string; city: string; note?: string };

/** Parse an ISO-ish date ("2024-03-14", "2024-03") to a UTC timestamp, or NaN. */
function toTime(date: string): number {
  const m = /^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/.exec(date.trim());
  if (!m) return Number.NaN;
  const year = Number(m[1]);
  const month = m[2] ? Number(m[2]) : 1;
  const day = m[3] ? Number(m[3]) : 1;
  const t = Date.UTC(year, month - 1, day);
  // Date.UTC rolls "2024-13" over to Jan 2025 and "2024-02-30" to Mar 2; reject instead.
  const d = new Date(t);
  if (d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return Number.NaN;
  return t;
}

/** Newest first. Undated or unparseable events sink to the end, keeping input order. */
export function sortEventsNewestFirst<T extends { date: string }>(events: readonly T[]): T[] {
  return events
    .map((e, i) => ({ e, i, t: toTime(e.date) }))
    .sort((a, b) => {
      const an = Number.isNaN(a.t);
      const bn = Number.isNaN(b.t);
      if (an !== bn) return an ? 1 : -1;
      if (an && bn) return a.i - b.i;
      return b.t - a.t || a.i - b.i;
    })
    .map(({ e }) => e);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2024-03-14" -> "Mar 2024". Unparseable input is returned as written. */
export function formatEventDate(date: string): string {
  const t = toTime(date);
  if (Number.isNaN(t)) return date;
  const d = new Date(t);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** mailto: link with an encoded subject. */
export function mailto(email: string, subject?: string): string {
  return subject ? `mailto:${email}?subject=${encodeURIComponent(subject)}` : `mailto:${email}`;
}

/** "$100,000+ over ten years" -> { figure: "$100,000+", rest: "over ten years" }. */
export function splitPledge(pledge: string): { figure: string; rest: string } {
  const m = /^\s*(\S*\d\S*)\s*(.*)$/.exec(pledge);
  if (!m) return { figure: pledge.trim(), rest: '' };
  return { figure: m[1], rest: m[2].trim() };
}


/**
 * Avatar initials. "Angela McNeal" -> "AM"; "Alaz Sengul & Martin Hunt" -> "AM"
 * (one letter per person); "Cher" -> "C".
 */
export function initials(name: string): string {
  const people = name
    .split(/\s*(?:&|\band\b)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean);
  if (people.length > 1) return people.slice(0, 2).map((p) => p[0].toUpperCase()).join('');
  const words = (people[0] ?? '').split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : '';
  return (first + last).toUpperCase();
}
