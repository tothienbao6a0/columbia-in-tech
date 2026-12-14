/**
 * Splits a sentence into the lead and its accent phrase, so a headline can set
 * the accent in the accent color without hard-coding the copy. When the accent is not
 * the sentence's ending, the whole sentence is the lead and the accent is empty.
 */
export function splitAccent(sentence: string, accent: string): [lead: string, accent: string] {
  const trimmed = sentence.trim();
  if (!accent || !trimmed.endsWith(accent)) return [trimmed, ''];
  return [trimmed.slice(0, trimmed.length - accent.length).trimEnd(), accent];
}

/**
 * The home banner shows each stat with a 2–4 word label instead of the full
 * sentence in site.ts. Labels pair with stats by position; a stat with no
 * short label keeps its own, so adding a stat never renders a blank.
 */
export function withShortLabels<T extends { label: string }>(stats: T[], labels: string[]): T[] {
  return stats.map((stat, i) => ({ ...stat, label: labels[i]?.trim() || stat.label }));
}

/**
 * "A thing. Another thing." -> ["A thing.", "Another thing."], so a paragraph
 * can set its second half in the accent color. One sentence -> [text, ''].
 */
export function firstSentence(text: string): [first: string, rest: string] {
  const trimmed = text.trim();
  const m = /^(.+?[.!?])\s+(\S.*)$/s.exec(trimmed);
  return m ? [m[1], m[2]] : [trimmed, ''];
}

/** ["A", "B", "C"] -> "A, B, and C"; two -> "A and B"; one -> "A". */
export function listPhrase(items: string[]): string {
  if (items.length < 2) return items.join('');
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items.at(-1)}`;
}
