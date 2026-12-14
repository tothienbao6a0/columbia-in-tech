'use client';

/**
 * The one sign-up flow. Validation and the mailto fallback live in
 * src/lib/signup.ts; this file only wires them to the DOM.
 *
 * Posts to `action` when set (fetch, falling back to a native submit);
 * otherwise opens the visitor's email app with their details filled in.
 * Before hydration (or with no JS) it is a plain native form: required
 * attributes, native selects, and a real method/action.
 */
import * as React from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import {
  FIELD_LABELS,
  MIN_CLASS_YEAR,
  buildMailto,
  maxClassYear,
  validate,
  type FieldName,
  type SignupErrors,
  type SignupFields,
} from '@/lib/signup';

type Props = {
  action: string | null;
  email: string;
  schools: string[];
  cities: string[];
  /**
   * maxClassYear() as of the server render. The page is static, so this is
   * the build year; the hint renders it first and switches to the visitor's
   * year after hydration, which keeps the first client render identical.
   */
  initialMaxYear: number;
};

const ORDER = Object.keys(FIELD_LABELS) as FieldName[];
const EMPTY: Required<SignupFields> = {
  name: '',
  email: '',
  school: '',
  classYear: '',
  city: '',
  linkedin: '',
  building: '',
};

const field =
  'h-12 rounded-xl border-0 bg-background px-4 text-base shadow-[inset_0_0_0_1px_transparent] transition-[box-shadow,background-color] md:text-[0.95rem] placeholder:text-muted-foreground/70 focus-visible:ring-[3px] focus-visible:ring-ring/35 aria-invalid:ring-[3px] aria-invalid:ring-destructive/25';

export default function JoinForm({ action, email, schools, cities, initialMaxYear }: Props) {
  const [hydrated, setHydrated] = React.useState(false);
  const [values, setValues] = React.useState<Required<SignupFields>>(EMPTY);
  const [touched, setTouched] = React.useState<Set<FieldName>>(new Set());
  const [errors, setErrors] = React.useState<SignupErrors>({});
  const [status, setStatus] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [done, setDone] = React.useState<null | 'post' | 'mailto'>(null);

  const formRef = React.useRef<HTMLFormElement>(null);
  const successRef = React.useRef<HTMLDivElement>(null);
  const [maxYear, setMaxYear] = React.useState(initialMaxYear);

  React.useEffect(() => {
    setHydrated(true);
    setMaxYear(maxClassYear());
  }, []);
  React.useEffect(() => {
    if (done) successRef.current?.focus();
  }, [done]);

  const check = (next: Required<SignupFields>) => validate(next, { schools, cities });

  const set = (name: FieldName, value: string) => {
    const next = { ...values, [name]: value };
    setValues(next);
    if (touched.has(name)) setErrors((e) => ({ ...e, [name]: check(next)[name] }));
  };

  const blur = (name: FieldName) => {
    setTouched((t) => new Set(t).add(name));
    setErrors((e) => ({ ...e, [name]: check(values)[name] }));
  };

  const focusField = (name: FieldName) => {
    const el = formRef.current?.querySelector<HTMLElement>(`[data-field="${name}"]`);
    el?.focus();
  };

  const onSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const all = check(values);
    setTouched(new Set(ORDER));
    setErrors(all);
    const bad = ORDER.filter((n) => all[n]);
    if (bad.length) {
      setStatus(`Check ${bad.length === 1 ? 'one field' : `${bad.length} fields`} above.`);
      focusField(bad[0]);
      return;
    }
    setStatus('');

    if (!action) {
      window.location.href = buildMailto(values, email);
      setDone('mailto');
      return;
    }

    setSending(true);
    setStatus('Sending…');
    try {
      // Cross-origin form endpoints rarely send CORS headers; an opaque
      // response still means the request went through.
      await fetch(action, { method: 'POST', body: new FormData(formRef.current!), mode: 'no-cors' });
      setDone('post');
    } catch {
      formRef.current?.submit();
    } finally {
      setSending(false);
      setStatus('');
    }
  };

  const reset = () => {
    setDone(null);
    requestAnimationFrame(() => focusField('name'));
  };

  if (done) {
    return (
      <div
        ref={successRef}
        tabIndex={-1}
        role="status"
        className="flex flex-col items-center px-2 py-10 text-center outline-none sm:py-16"
      >
        <span className="join-check relative isolate grid size-20 place-items-center rounded-full bg-columbia text-columbia-ink">
          <svg viewBox="0 0 24 24" className="size-9" fill="none" aria-hidden="true">
            <path
              d="M5 12.5l4.5 4.5L19 7.5"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={1}
              className="join-check-path"
            />
          </svg>
        </span>
        <h3 className="display mt-8 text-4xl sm:text-5xl">
          You're <span className="accent">in.</span>
        </h3>
        <p className="mt-4 max-w-sm text-lg leading-relaxed text-muted-foreground">
          {done === 'mailto'
            ? 'Press send in your email app to finish.'
            : 'Watch your inbox for the monthly letter.'}
        </p>
        {done === 'mailto' && (
          <p className="mt-4 text-sm text-muted-foreground">
            Nothing opened? Email{' '}
            <a className="text-columbia-deep underline-offset-4 hover:underline" href={`mailto:${email}`}>
              {email}
            </a>
            .
          </p>
        )}
        <Button type="button" variant="ghost" onClick={reset} className="mt-8 h-11 rounded-full px-5 hover:bg-background">
          Edit my details
        </Button>
        <style>{CHECK_CSS}</style>
      </div>
    );
  }

  const describe = (name: FieldName, hint?: string) =>
    [hint, errors[name] ? `e-${name}` : null].filter(Boolean).join(' ') || undefined;

  const err = (name: FieldName) =>
    errors[name] ? (
      <p id={`e-${name}`} className="animate-in fade-in-0 slide-in-from-top-1 px-1 text-sm text-destructive duration-200">
        {errors[name]}
      </p>
    ) : null;

  const opt = <span className="font-normal text-muted-foreground">Optional</span>;

  const selectField = (name: 'school' | 'city', label: string, options: string[]) => (
    <div className="grid content-start gap-2.5">
      <Label htmlFor={`f-${name}`} className="px-1">
        {label}
      </Label>
      {hydrated ? (
        <Select
          name={name}
          value={values[name]}
          onValueChange={(v) => {
            set(name, v);
            setTouched((t) => new Set(t).add(name));
            setErrors((e) => ({ ...e, [name]: undefined }));
          }}
        >
          <SelectTrigger
            id={`f-${name}`}
            data-field={name}
            aria-invalid={errors[name] ? true : undefined}
            aria-describedby={describe(name)}
            className={cn(field, 'w-full pr-3 data-[size=default]:h-12')}
          >
            <SelectValue placeholder="Choose one" />
          </SelectTrigger>
          <SelectContent
            position="popper"
            sideOffset={6}
            className="rounded-2xl border-0 bg-popover p-1.5 shadow-[var(--shadow-float)] ring-0"
          >
            {options.map((o) => (
              <SelectItem key={o} value={o} className="min-h-11 rounded-xl px-3 text-[0.95rem]">
                {o}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <select
          id={`f-${name}`}
          name={name}
          required
          defaultValue=""
          className={cn(field, 'w-full appearance-none')}
        >
          <option value="" disabled>
            Choose one
          </option>
          {options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      )}
      {err(name)}
    </div>
  );

  return (
    <form
      ref={formRef}
      method="post"
      action={action ?? `mailto:${email}?subject=${encodeURIComponent('Join Columbia in Tech')}`}
      encType={action ? undefined : 'text/plain'}
      noValidate={hydrated}
      onSubmit={onSubmit}
      className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2"
    >
      <div className="grid content-start gap-2.5 sm:col-span-2">
        <Label htmlFor="f-name" className="px-1">
          Name
        </Label>
        <Input
          id="f-name"
          name="name"
          data-field="name"
          autoComplete="name"
          required
          value={values.name}
          onChange={(e) => set('name', e.target.value)}
          onBlur={() => blur('name')}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={describe('name')}
          className={field}
        />
        {err('name')}
      </div>

      <div className="grid content-start gap-2.5 sm:col-span-2">
        <Label htmlFor="f-email" className="px-1">
          Email
        </Label>
        <Input
          id="f-email"
          name="email"
          data-field="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          spellCheck={false}
          required
          value={values.email}
          onChange={(e) => set('email', e.target.value)}
          onBlur={() => blur('email')}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={describe('email')}
          className={field}
        />
        {err('email')}
      </div>

      {selectField('school', 'School', schools)}

      <div className="grid content-start gap-2.5">
        <Label htmlFor="f-classYear" className="px-1">
          Class year
        </Label>
        <Input
          id="f-classYear"
          name="classYear"
          data-field="classYear"
          inputMode="numeric"
          autoComplete="off"
          pattern="[0-9]{4}"
          maxLength={4}
          required
          placeholder="2014"
          value={values.classYear}
          onChange={(e) => set('classYear', e.target.value)}
          onBlur={() => blur('classYear')}
          aria-invalid={errors.classYear ? true : undefined}
          aria-describedby={describe('classYear', errors.classYear ? undefined : 'h-classYear')}
          className={cn(field, 'tabular-nums')}
        />
        {errors.classYear ? (
          err('classYear')
        ) : (
          <p id="h-classYear" className="px-1 text-sm text-muted-foreground">
            {MIN_CLASS_YEAR} to {maxYear}
          </p>
        )}
      </div>

      <div className="sm:col-span-2">{selectField('city', 'City', cities)}</div>

      <div className="grid content-start gap-2.5 sm:col-span-2">
        <Label htmlFor="f-linkedin" className="px-1">
          LinkedIn {opt}
        </Label>
        <Input
          id="f-linkedin"
          name="linkedin"
          data-field="linkedin"
          inputMode="url"
          autoComplete="url"
          spellCheck={false}
          value={values.linkedin}
          onChange={(e) => set('linkedin', e.target.value)}
          onBlur={() => blur('linkedin')}
          aria-invalid={errors.linkedin ? true : undefined}
          aria-describedby={describe('linkedin')}
          className={field}
        />
        {err('linkedin')}
      </div>

      <div className="grid content-start gap-2.5 sm:col-span-2">
        <Label htmlFor="f-building" className="px-1">
          Building {opt}
        </Label>
        <Textarea
          id="f-building"
          name="building"
          data-field="building"
          rows={3}
          maxLength={2000}
          value={values.building}
          onChange={(e) => set('building', e.target.value)}
          onBlur={() => blur('building')}
          aria-invalid={errors.building ? true : undefined}
          aria-describedby={describe('building')}
          className={cn(field, 'h-auto min-h-28 resize-none py-3 leading-relaxed')}
        />
        {err('building')}
      </div>

      <div className="flex flex-col items-stretch gap-3 pt-2 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
        <p role="status" aria-live="polite" className="order-2 min-h-5 px-1 text-sm text-muted-foreground sm:order-1">
          {status}
        </p>
        <Button
          type="submit"
          disabled={sending}
          className="group order-1 h-13 rounded-full px-7 text-[0.95rem] shadow-[var(--shadow-soft)] transition-[transform,background-color] duration-200 active:scale-[0.98] sm:order-2"
        >
          Join
          <ArrowRight className="transition-transform duration-300 ease-[var(--ease-out-soft)] group-hover:translate-x-0.5" />
        </Button>
      </div>
    </form>
  );
}

const CHECK_CSS = `
.join-check { animation: join-pop 700ms var(--ease-out-soft) both; }
.join-check::after {
  content: ''; position: absolute; inset: 0; border-radius: 9999px;
  background: var(--columbia); animation: join-halo 1100ms var(--ease-out-soft) 150ms both; z-index: -1;
}
.join-check-path { stroke-dasharray: 1; stroke-dashoffset: 1; animation: join-draw 520ms var(--ease-out-soft) 260ms forwards; }
@keyframes join-pop { from { transform: scale(0.6); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes join-halo { from { transform: scale(1); opacity: 0.6; } to { transform: scale(1.7); opacity: 0; } }
@keyframes join-draw { to { stroke-dashoffset: 0; } }
@media (prefers-reduced-motion: reduce) { .join-check-path { stroke-dashoffset: 0; } }
`;

