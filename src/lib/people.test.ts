import { describe, expect, it } from 'vitest';
import { namesByOrg, personLine, room, unbroken } from './people';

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

describe('namesByOrg', () => {
  it('names people at one company together, in order', () => {
    const people = [{ name: 'A', org: 'X' }, { name: 'B', org: 'Y' }, { name: 'C', org: 'Y' }, { name: 'D', org: 'Z' }];
    expect(namesByOrg(people)).toBe('A of X, B and C of Y, and D of Z');
  });
  it('leaves out anyone without a company', () => {
    expect(namesByOrg([{ name: 'A', org: 'X' }, { name: 'B' }])).toBe('A of X');
    expect(namesByOrg([])).toBe('');
  });
});

describe('room', () => {
  const a = [{ name: 'A1' }, { name: 'A2' }, { name: 'A3' }];
  const b = [{ name: 'B1' }, { name: 'A2' }];
  const photos = { A1: '/a1.jpg', A2: '/a2.jpg', A3: '/a3.jpg', B1: '/b1.jpg' };

  it('deals the groups round-robin', () => {
    expect(room([a, b], photos).map((f) => f.name)).toEqual(['A1', 'B1', 'A2', 'A3']);
  });
  it('shows each person once, with their portrait', () => {
    const faces = room([a, b], photos);
    expect(faces.filter((f) => f.name === 'A2')).toHaveLength(1);
    expect(faces[0].photo).toBe('/a1.jpg');
  });
  it('leaves out anyone without a portrait', () => {
    expect(room([a, b], { B1: '/b1.jpg' }).map((f) => f.name)).toEqual(['B1']);
  });
  it('is empty with no portraits', () => {
    expect(room([a, b], {})).toEqual([]);
  });
});
