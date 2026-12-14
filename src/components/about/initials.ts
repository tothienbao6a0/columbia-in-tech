/** Monogram for a name: first and last initials, uppercased. "Kevin Zhang" -> "KZ". */
export function initials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => /\p{L}/u.test(w));
  if (words.length === 0) return '';
  const first = words[0].match(/\p{L}/u)?.[0] ?? '';
  if (words.length === 1) return first.toUpperCase();
  const last = words[words.length - 1].match(/\p{L}/u)?.[0] ?? '';
  return (first + last).toUpperCase();
}

/**
 * Split a headline around its accent phrase so the phrase can be set in a
 * quieter color. Returns the whole text as `lead` when the phrase is absent.
 */
export function splitAccent(text: string, accent: string): { lead: string; accent: string; tail: string } {
  const i = accent ? text.lastIndexOf(accent) : -1;
  if (i < 0) return { lead: text, accent: '', tail: '' };
  return { lead: text.slice(0, i), accent, tail: text.slice(i + accent.length) };
}
