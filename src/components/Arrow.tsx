import { cn } from '@/lib/utils';

const paths = {
  right: 'M3.5 8h9M8.75 4.25 12.5 8l-3.75 3.75',
  down: 'M8 3.5v9M4.25 8.75 8 12.5l3.75-3.75',
  out: 'M5 11 11 5M6 5h5v5',
};

/** The one arrow: right (go), down (on this page), out (opens elsewhere). */
export default function Arrow({ dir = 'right', className }: { dir?: keyof typeof paths; className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={cn('size-3.5 shrink-0', className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[dir]} />
    </svg>
  );
}
