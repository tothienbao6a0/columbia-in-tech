import { describe, expect, it } from 'vitest';
import { initials, roleLine } from './initials';

describe('initials', () => {
  it.each([
    ['Kevin Zhang', 'KZ'],
    ['Shruti Van Dyke Gandhi', 'SG'],
    ['Maya', 'M'],
    ['  amesh   sarecha ', 'AS'],
    ['Jean-Denis Greze', 'JG'],
    ['', ''],
  ])('%s -> %s', (name, out) => {
    expect(initials(name)).toBe(out);
  });
});

describe('roleLine', () => {
  it('joins role and org, skipping blanks', () => {
    expect(roleLine('Partner', 'Bain Capital Ventures')).toBe('Partner · Bain Capital Ventures');
    expect(roleLine('Student Fellow')).toBe('Student Fellow');
    expect(roleLine(undefined, 'Doppel')).toBe('Doppel');
    expect(roleLine()).toBe('');
  });
});
