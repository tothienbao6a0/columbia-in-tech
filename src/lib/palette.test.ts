import { describe, expect, it } from 'vitest';
import { TONES, TONE_ORDER, toneBackground, toneFor } from './palette';

describe('toneFor', () => {
  it('is stable for the same key', () => {
    expect(toneFor('Kevin Zhang')).toBe(toneFor('Kevin Zhang'));
  });

  it('always returns a tone in the palette', () => {
    for (const name of ['', 'a', 'Irene Koo', 'Alaz Sengul & Martin Hunt']) {
      expect(TONE_ORDER).toContain(toneFor(name));
    }
  });

  it('spreads a real roster over more than one tone', () => {
    const names = ['Kevin Zhang', 'Irene Koo', 'Angela Liu', 'Hadley Callaway', 'Samuel Fu', 'Tamar Vidra'];
    expect(new Set(names.map(toneFor)).size).toBeGreaterThan(1);
  });
});

describe('toneBackground', () => {
  it('builds a top-to-bottom gradient from the tone stops', () => {
    expect(toneBackground('navy')).toBe(`linear-gradient(180deg, ${TONES.navy.from}, ${TONES.navy.to})`);
  });
});
