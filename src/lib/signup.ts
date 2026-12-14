/**
 * Join-form logic, kept free of the DOM so it can be tested: field
 * validation and the mailto fallback used while `signup.action` is null.
 */

export type SignupFields = {
  name: string;
  email: string;
  school: string;
  classYear: string;
  city: string;
  linkedin?: string;
  building?: string;
};

export type FieldName = keyof SignupFields;
export type SignupErrors = Partial<Record<FieldName, string>>;

/** Order matters: it is the order fields appear in the form and the email. */
export const FIELD_LABELS: Record<FieldName, string> = {
  name: 'Name',
  email: 'Email',
  school: 'School',
  classYear: 'Class year',
  city: 'City',
  linkedin: 'LinkedIn',
  building: 'Building',
};

export const MIN_CLASS_YEAR = 1950;
/** Rising seniors and recent admits can sign up ahead of graduating. */
export const CLASS_YEAR_LOOKAHEAD = 4;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Latest class year accepted on `now`. */
export function maxClassYear(now: Date = new Date()): number {
  return now.getFullYear() + CLASS_YEAR_LOOKAHEAD;
}

export function classYearError(value: string, now: Date = new Date()): string | undefined {
  const v = value.trim();
  if (!v) return 'Enter your class year.';
  if (!/^\d{4}$/.test(v)) return 'Use four digits, like 2014.';
  const year = Number(v);
  const max = maxClassYear(now);
  if (year < MIN_CLASS_YEAR || year > max) return `Enter a year from ${MIN_CLASS_YEAR} to ${max}.`;
  return undefined;
}

/** Accepts `linkedin.com/in/x` with or without scheme or `www.`. */
export function linkedinError(value: string): string | undefined {
  const v = value.trim();
  if (!v) return undefined;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
  } catch {
    return 'Enter a LinkedIn profile URL.';
  }
  const host = url.hostname.toLowerCase();
  if (host !== 'linkedin.com' && !host.endsWith('.linkedin.com')) {
    return 'Enter a LinkedIn profile URL.';
  }
  return undefined;
}

export function validate(
  fields: SignupFields,
  opts: { schools?: readonly string[]; cities?: readonly string[]; now?: Date } = {},
): SignupErrors {
  const errors: SignupErrors = {};
  if (!fields.name.trim()) errors.name = 'Enter your name.';

  const email = fields.email.trim();
  if (!email) errors.email = 'Enter your email.';
  else if (!EMAIL.test(email)) errors.email = 'Enter an email like name@example.com.';

  if (!fields.school) errors.school = 'Choose your school.';
  else if (opts.schools && !opts.schools.includes(fields.school)) errors.school = 'Choose your school.';

  const year = classYearError(fields.classYear, opts.now);
  if (year) errors.classYear = year;

  if (!fields.city) errors.city = 'Choose a city.';
  else if (opts.cities && !opts.cities.includes(fields.city)) errors.city = 'Choose a city.';

  const li = linkedinError(fields.linkedin ?? '');
  if (li) errors.linkedin = li;

  if ((fields.building ?? '').length > 2000) errors.building = 'Keep this under 2,000 characters.';
  return errors;
}

/** Plain-text email body, one `Label: value` per line, CRLF as RFC 6068 asks. */
export function buildBody(fields: SignupFields): string {
  const lines = (Object.keys(FIELD_LABELS) as FieldName[])
    .map((key) => [FIELD_LABELS[key], (fields[key] ?? '').trim().replace(/\r?\n/g, '\r\n')] as const)
    .filter(([, value]) => value !== '')
    .map(([label, value]) => `${label}: ${value}`);
  return ['Please add me to Columbia in Tech.', '', ...lines].join('\r\n');
}

export function buildSubject(fields: SignupFields): string {
  const name = fields.name.trim();
  const year = fields.classYear.trim();
  return `Join Columbia in Tech: ${name}${year ? ` '${year.slice(-2)}` : ''}`;
}

export function buildMailto(fields: SignupFields, email: string): string {
  const subject = encodeURIComponent(buildSubject(fields));
  const body = encodeURIComponent(buildBody(fields));
  return `mailto:${email}?subject=${subject}&body=${body}`;
}
