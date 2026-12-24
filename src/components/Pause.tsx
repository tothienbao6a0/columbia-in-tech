'use client';

/* Stops a picture that moves by itself, and starts it again: whoever is distracted by it can read in peace. */
export default function Pause({ paused, onChange }: { paused: boolean; onChange: (paused: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!paused)}
      aria-label={paused ? 'Play the moving picture' : 'Pause the moving picture'}
      className="absolute right-3 bottom-3 z-10 grid size-11 place-items-center rounded-full text-white opacity-70 transition-opacity hover:opacity-100 focus-visible:opacity-100 motion-reduce:hidden"
    >
      <span className="grid size-8 place-items-center rounded-full bg-black/45">
        <svg viewBox="0 0 12 12" className="size-3" fill="currentColor" aria-hidden="true">
          {paused ? <path d="M3 1.6v8.8c0 .5.5.8.9.5l6.6-4.4a.6.6 0 0 0 0-1L3.9 1.1c-.4-.3-.9 0-.9.5Z" /> : <path d="M2.5 1h2v10h-2zM7.5 1h2v10h-2z" />}
        </svg>
      </span>
    </button>
  );
}
