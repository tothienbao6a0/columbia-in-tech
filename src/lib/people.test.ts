import { describe, expect, it } from 'vitest';
import { personLine } from './people';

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
