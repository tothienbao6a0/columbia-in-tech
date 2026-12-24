import { ViewTransition, type ReactNode } from 'react';

/**
 * A template mounts afresh on every navigation, so the page inside it enters
 * and exits (a layout persists and never would). The old page leaves quickly
 * and softly; the new one settles in under it, and its own title then rises
 * as it always does. The header and footer sit outside, so they hold still.
 * Browser back and forward swap instantly (React skips them on purpose).
 */
export default function Template({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page-in" exit="page-out" default="none">
      {children}
    </ViewTransition>
  );
}
