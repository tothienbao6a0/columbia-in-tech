import type { ReactNode } from 'react';

/** Demos 2 to 5 bring their own header and footer. */
export default function DemosLayout({ children }: { children: ReactNode }) {
  return <main id="main">{children}</main>;
}
