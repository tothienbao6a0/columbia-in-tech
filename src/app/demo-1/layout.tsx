import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import SiteFooter from '@/components/demo1/SiteFooter';
import SiteHeader from '@/components/demo1/SiteHeader';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Demo 1: the first version of the site, whole. */
export default function DemoOneLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="main">{children}</main>
      <SiteFooter />
    </>
  );
}
