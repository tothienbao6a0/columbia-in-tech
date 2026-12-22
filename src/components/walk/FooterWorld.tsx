'use client';

/*
 * The footer's picture of the Flatiron, alive. The still (rendered from the same
 * pose) shows at once and stays for reduced motion or without WebGL; as the
 * footer comes near, the world itself loads (footer-world.ts) and fades in
 * over it, moving.
 */
import Image, { type StaticImageData } from 'next/image';
import { useEffect, useRef } from 'react';

export default function FooterWorld({ still, className }: { still: StaticImageData; className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current!;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let disposed = false;
    let teardown = () => {};
    const near = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        near.disconnect();
        import('./footer-world')
          .then((m) => m.mountFooterWorld(host))
          .then((t) => (disposed ? t() : (teardown = t)))
          .catch(() => {}); // the still stays
      },
      { rootMargin: '600px 0px' },
    );
    near.observe(host);
    return () => {
      disposed = true;
      near.disconnect();
      teardown();
    };
  }, []);

  return (
    <div ref={hostRef} className={`relative ${className ?? ''}`}>
      <Image src={still} alt="" sizes="100vw" className="block h-auto w-full" />
    </div>
  );
}
