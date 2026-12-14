'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { initReveal } from '@/scripts/reveal';

/** Runs the scroll reveal on first load and after every client-side navigation. */
export default function RevealInit() {
  const path = usePathname();
  useEffect(() => initReveal(), [path]);
  return null;
}
