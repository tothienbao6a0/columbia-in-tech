import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = {
  title: 'Not found',
  description: 'This page does not exist.',
};

export default function NotFound() {
  return (
    <section className="shell flex min-h-[80dvh] flex-col items-center justify-center pb-8 pt-36 text-center">
      <h1 className="display animate-rise text-[7rem] leading-none sm:text-[12rem]">
        <span className="accent">Lost?</span>
      </h1>
      <p className="animate-rise mt-6 text-lg text-muted-foreground" style={{ animationDelay: '80ms' }}>
        No page here.
      </p>
      <div className="animate-rise mt-10 flex flex-wrap justify-center gap-3" style={{ animationDelay: '160ms' }}>
        <Button asChild className="group h-12 rounded-full px-6 text-[0.95rem] shadow-[var(--shadow-soft)]">
          <Link href="/">
            Home
            <ArrowRight className="transition-transform duration-300 group-hover:translate-x-0.5" />
          </Link>
        </Button>
        <Button asChild variant="secondary" className="h-12 rounded-full px-6 text-[0.95rem]">
          <Link href="/membership">Membership</Link>
        </Button>
      </div>
    </section>
  );
}
