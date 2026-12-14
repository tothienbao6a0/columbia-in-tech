import { describe, expect, it } from 'vitest';
import { personLine, unbroken } from './people';

describe('personLine', () => {
  it('joins role and org', () => {
    expect(personLine({ role: 'CFO', org: 'ThoughtSpot' })).toBe('CFO, ThoughtSpot');
  });
  it('uses whichever half exists', () => {
    expect(personLine({ org: 'Anthropic' })).toBe('Anthropic');
    expect(personLine({ role: 'Student Fellow' })).toBe('Student Fellow');
  });
  it('is empty with neither', () => {
    expect(personLine({})).toBe('');
  });
});

describe('unbroken', () => {
  it('joins a class year with a non-breaking space', () => {
    expect(unbroken('SEAS ’15')).toBe('SEAS\u00a0’15');
    expect(unbroken('CC  ’08')).toBe('CC\u00a0’08');
  });
});
