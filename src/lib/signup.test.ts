import { describe, expect, it } from 'vitest';
import {
  buildBody,
  buildMailto,
  classYearError,
  linkedinError,
  maxClassYear,
  validate,
  type SignupFields,
} from './signup';

const now = new Date('2026-12-13T12:00:00Z');
const schools = ['Columbia College', 'Barnard'];
const cities = ['New York', 'Elsewhere'];

const valid: SignupFields = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  school: 'Columbia College',
  classYear: '2014',
  city: 'New York',
  linkedin: '',
  building: '',
};

describe('validate', () => {
  it('passes a complete form', () => {
    expect(validate(valid, { schools, cities, now })).toEqual({});
  });

  it('flags every required field when empty', () => {
    const errors = validate(
      { name: ' ', email: '', school: '', classYear: '', city: '' },
      { schools, cities, now },
    );
    expect(Object.keys(errors).sort()).toEqual(['city', 'classYear', 'email', 'name', 'school']);
  });

  it('rejects a malformed email', () => {
    expect(validate({ ...valid, email: 'ada@example' }, { now }).email).toBeDefined();
    expect(validate({ ...valid, email: 'ada example.com' }, { now }).email).toBeDefined();
  });

  it('rejects a school or city outside the list', () => {
    const errors = validate({ ...valid, school: 'Law', city: 'Mars' }, { schools, cities, now });
    expect(errors.school).toBeDefined();
    expect(errors.city).toBeDefined();
  });

  it('validates the optional LinkedIn only when present', () => {
    expect(validate({ ...valid, linkedin: 'example.com/ada' }, { now }).linkedin).toBeDefined();
    expect(validate({ ...valid, linkedin: 'linkedin.com/in/ada' }, { now }).linkedin).toBeUndefined();
  });
});

describe('classYearError', () => {
  it('accepts 1950 through current year + 4', () => {
    expect(classYearError('1950', now)).toBeUndefined();
    expect(classYearError('2030', now)).toBeUndefined();
  });

  it('rejects years outside the range', () => {
    expect(classYearError('1949', now)).toMatch(/1950 to 2030/);
    expect(classYearError('2031', now)).toMatch(/1950 to 2030/);
  });

  it('requires exactly four digits', () => {
    expect(classYearError('14', now)).toMatch(/four digits/);
    expect(classYearError("'14", now)).toMatch(/four digits/);
    expect(classYearError('20145', now)).toMatch(/four digits/);
    expect(classYearError('', now)).toMatch(/Enter/);
  });
});

describe('maxClassYear', () => {
  it('is the year of `now` plus the lookahead, and matches the validation bound', () => {
    expect(maxClassYear(now)).toBe(2030);
    expect(classYearError(String(maxClassYear(now)), now)).toBeUndefined();
    expect(classYearError(String(maxClassYear(now) + 1), now)).toBeDefined();
  });
});

describe('linkedinError', () => {
  it('accepts linkedin hosts with or without scheme', () => {
    expect(linkedinError('https://www.linkedin.com/in/ada')).toBeUndefined();
    expect(linkedinError('linkedin.com/in/ada')).toBeUndefined();
  });

  it('rejects look-alike hosts', () => {
    expect(linkedinError('https://notlinkedin.com/in/ada')).toBeDefined();
    expect(linkedinError('https://linkedin.com.evil.io/in/ada')).toBeDefined();
  });
});

describe('buildMailto', () => {
  const fields: SignupFields = {
    ...valid,
    name: 'Zoë & Co',
    building: 'Line one\nLine two?',
  };
  const url = buildMailto(fields, 'team@columbiaintech.com');

  it('targets the team address with subject and body', () => {
    expect(url.startsWith('mailto:team@columbiaintech.com?subject=')).toBe(true);
    expect(url).toContain('&body=');
  });

  it('round-trips through decodeURIComponent', () => {
    const query = new URLSearchParams(url.split('?')[1]?.replace(/\+/g, '%2B'));
    expect(query.get('subject')).toBe("Join Columbia in Tech: Zoë & Co '14");
    expect(query.get('body')).toBe(buildBody(fields));
  });

  it('encodes reserved characters and uses CRLF line breaks', () => {
    expect(url).not.toContain(' ');
    expect(url).toContain('Zo%C3%AB%20%26%20Co');
    expect(url).toContain('%0D%0A');
    expect(url.split('%0D%0A').join('')).not.toContain('%0A');
    expect(url.match(/&/g)).toHaveLength(1);
    expect(url.match(/\?/g)).toHaveLength(1);
  });

  it('omits empty optional fields and keeps multi-line answers', () => {
    const body = buildBody(fields);
    expect(body).not.toContain('LinkedIn:');
    expect(body).toContain('Building: Line one\r\nLine two?');
    expect(body.split('\r\n')[0]).toBe('Please add me to Columbia in Tech.');
  });
});
