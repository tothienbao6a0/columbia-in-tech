import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@/styles/global.css';
import RevealInit from '@/components/site/RevealInit';
import SiteFooter from '@/components/site/SiteFooter';
import SiteHeader from '@/components/site/SiteHeader';
import { site } from '@/data/site';

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.name} — ${site.tagline}`, template: `%s — ${site.name}` },
  description: site.description,
  alternates: {
    canonical: './',
    types: { 'text/plain': '/llms.txt', 'application/json': '/site.json' },
  },
  openGraph: { type: 'website', siteName: site.name },
  twitter: { card: 'summary_large_image' },
  icons: { icon: [{ url: '/favicon.svg', type: 'image/svg+xml' }, { url: '/favicon.ico', sizes: '32x32' }] },
};

export const viewport: Viewport = { themeColor: '#fbfaf7' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Progressive reveal: content is visible without JS; this opts into the animation. */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
        {/* The one font file (Allo cut to the site's weight; scripts/fonts/subset.py), fetched before the CSS asks. */}
        <link rel="preload" href="/fonts/allo-cit.woff2" as="font" type="font/woff2" crossOrigin="" />
      </head>
      <body className="min-h-dvh">
        <a
          href="#main"
          className="fixed left-4 top-[-100px] z-[100] rounded-full bg-primary px-4 py-3 text-primary-foreground focus:top-3"
        >
          Skip to content
        </a>
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
        <RevealInit />
      </body>
    </html>
  );
}
