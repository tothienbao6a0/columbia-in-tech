/**
 * Splits a sentence into the lead and its accent phrase, so a headline can set
 * the accent in the serif without hard-coding the copy. When the accent is not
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
