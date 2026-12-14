import type { Metadata } from 'next';
import { ArrowDown } from 'lucide-react';
import SectionIntro from '@/components/SectionIntro';
import Eligibility from '@/components/membership/Eligibility';
import Includes from '@/components/membership/Includes';
import JoinForm from '@/components/membership/JoinForm';
import { Button } from '@/components/ui/button';
import { membership, signup, site } from '@/data/site';
import { maxClassYear } from '@/lib/signup';

export const metadata: Metadata = {
  title: 'Membership',
  description:
    'Who is eligible for Columbia in Tech and what membership includes. No application: if you are eligible, you are in.',
};

const mail = (subject: string) => `mailto:${site.email}?subject=${encodeURIComponent(subject)}`;
const link = 'font-medium text-foreground underline-offset-4 hover:text-columbia-deep hover:underline';

export default function MembershipPage() {
  return (
    <>
      <section className="shell flex flex-col items-center pb-8 pt-40 text-center sm:pt-52" aria-labelledby="hero-title">
        <h1 id="hero-title" className="display animate-rise max-w-4xl text-[3.25rem] sm:text-8xl">
          Join Columbia <br className="sm:hidden" />
          in <span className="accent">Tech.</span>
        </h1>
        <p className="animate-rise mt-6 text-lg text-muted-foreground" style={{ animationDelay: '80ms' }}>
          {membership.note}
        </p>
        <div className="animate-rise mt-10" style={{ animationDelay: '160ms' }}>
          <Button
            asChild
            className="group h-12 rounded-full px-6 text-[0.95rem] shadow-[var(--shadow-soft)] transition-transform duration-200 active:scale-[0.97]"
          >
            <a href="#join">
              Sign up
              <ArrowDown className="transition-transform duration-300 group-hover:translate-y-0.5" />
            </a>
          </Button>
        </div>
      </section>

      <Eligibility />
      <Includes />

      <section id="join" className="shell scroll-mt-16 py-20 sm:py-28" aria-labelledby="join-title">
        <SectionIntro id="join-title">
          One form. You&apos;re <span className="accent">in.</span>
        </SectionIntro>
        <div data-reveal className="mx-auto max-w-2xl rounded-[2rem] bg-surface p-5 shadow-[var(--shadow-float)] sm:p-10">
          <JoinForm
            action={signup.action}
            email={site.email}
            schools={signup.schools}
            cities={signup.cities}
            initialMaxYear={maxClassYear()}
          />
        </div>
      </section>

      <section className="shell pb-16 pt-4" aria-label="Other ways in">
        <p className="text-center text-muted-foreground" data-reveal>
          Want to help?{' '}
          <a href={mail('Volunteer')} className={link}>
            Volunteer
          </a>
          {' or '}
          <a href={mail('Partnerships & press')} className={link}>
            partner with us
          </a>
          .
        </p>
      </section>
    </>
  );
}
