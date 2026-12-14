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

/** "Role · Org", omitting whichever is missing. */
export function roleLine(role?: string, org?: string): string {
  return [role, org].filter(Boolean).join(' · ');
}
