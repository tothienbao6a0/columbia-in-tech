/*
 * The letter run's few words, laid over the world: how far along, the letters
 * in hand, the streak, and which way to go; the keys, until each is used; and
 * the result. Text changes come as props; what moves every frame (the clock's
 * ring, the arrow, the head of steam filling the pill) is set by Walk.tsx as
 * CSS variables on the root, so a frame never renders React.
 */
import { heroGame } from '@/data/site';
import { cn } from '@/lib/utils';

export type HudView = {
  on: boolean;
  reached: number;
  of: number;
  letters: number;
  streak: number;
  /** The keys not used yet, by name. */
  keys: ('run' | 'sprint' | 'pounce' | 'roar')[];
  result: { letters: number; time: string; best: string | null } | null;
};
export const NO_HUD: HudView = { on: false, reached: 0, of: 0, letters: 0, streak: 0, keys: [], result: null };

const PILL = 'rounded-full bg-white/75 text-[#13284b] shadow-[0_1px_2px_rgb(19_40_75/0.12),0_6px_20px_-8px_rgb(19_40_75/0.3)] backdrop-blur-md';
const BUTTON = 'cursor-pointer select-none transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#13284b]';

export default function Hud({ view, touch, onAgain, onLeap, onRoar }: { view: HudView; touch: boolean; onAgain: () => void; onLeap: (down: boolean) => void; onRoar: () => void }) {
  const { on, result, keys } = view;
  return (
    <>
      <div
        className={cn('pointer-events-none absolute top-4 left-4 z-10 overflow-hidden transition-opacity duration-300 sm:top-6 sm:left-1/2 sm:-translate-x-1/2', PILL, on ? 'opacity-100' : 'opacity-0')}
        aria-hidden={!on}
      >
        <div className="absolute inset-0 origin-left bg-[#8fc0e0]/70" style={{ transform: 'scaleX(var(--flow, 0))' }} />
        <div className="relative flex h-11 items-center gap-3 pr-4 pl-1.5 text-[14px] sm:gap-4 sm:pr-5 sm:pl-2 sm:text-[15px] whitespace-nowrap tabular-nums">
          <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
            <circle cx="16" cy="16" r="13" fill="none" stroke="#13284b" strokeOpacity="0.14" strokeWidth="3" />
            <circle cx="16" cy="16" r="13" fill="none" stroke="#13284b" strokeWidth="3" strokeLinecap="round" pathLength="1" transform="rotate(-90 16 16)" style={{ strokeDasharray: 'var(--left, 1) 1', opacity: 'min(1, calc(var(--left, 1) * 40))' }} />
            <path d="M16 9l4.4 11-4.4-2.6L11.6 20z" fill="#13284b" style={{ transform: 'rotate(calc(var(--aim, 0) * 1rad))', transformOrigin: '16px 16px' }} />
          </svg>
          <span>{heroGame.address(view.reached, view.of)}</span>
          <span>{heroGame.letters(view.letters)}</span>
          {view.streak > 1 && <span key={view.streak} className="transition-transform duration-300 ease-out starting:scale-150 motion-reduce:transition-none">{heroGame.streak(view.streak)}</span>}
        </div>
      </div>

      {!touch && keys.length > 0 && !result && (
        <ul className="pointer-events-none absolute bottom-6 left-1/2 z-10 flex -translate-x-1/2 gap-2 text-[14px] whitespace-nowrap">
          {keys.map((k) => (
            <li key={k} className={cn('flex h-10 items-center gap-2 px-4', PILL)}>
              <span className="rounded-md bg-[#13284b]/10 px-1.5 py-0.5">{heroGame.keys[k].key}</span>
              {heroGame.keys[k].does}
            </li>
          ))}
        </ul>
      )}
      {touch && keys.includes('run') && !result && <p className={cn('pointer-events-none absolute bottom-40 left-1/2 z-10 flex h-10 -translate-x-1/2 items-center px-4 text-[14px] whitespace-nowrap', PILL)}>{heroGame.steer}</p>}

      {touch && (
        <div className="absolute right-4 bottom-[76px] z-10 flex items-end gap-3 text-[15px]">
          <button type="button" className={cn('size-16', PILL, BUTTON)} onPointerDown={onRoar}>
            {heroGame.keys.roar.does}
          </button>
          <button type="button" className={cn('size-20', PILL, BUTTON)} onPointerDown={() => onLeap(true)} onPointerUp={() => onLeap(false)} onPointerCancel={() => onLeap(false)} onPointerLeave={() => onLeap(false)}>
            {heroGame.keys.pounce.does}
          </button>
        </div>
      )}

      <div role="status" className="pointer-events-none absolute inset-x-0 top-[22%] z-10 flex justify-center">
        {result && (
          <div className="flex flex-col items-center gap-1 rounded-3xl bg-white/80 px-8 py-6 text-center text-[#13284b] shadow-[0_1px_2px_rgb(19_40_75/0.12),0_18px_50px_-18px_rgb(19_40_75/0.45)] backdrop-blur-md transition duration-300 ease-out starting:scale-90 starting:opacity-0 motion-reduce:transition-none">
            <p className="text-3xl tabular-nums">{heroGame.result(result.letters, result.time)}</p>
            {result.best && <p className="text-[15px] tabular-nums opacity-70">{result.best}</p>}
            <button type="button" onClick={onAgain} className={cn('pointer-events-auto mt-3 h-11 rounded-full bg-[#13284b] px-6 text-[15px] text-white', BUTTON)}>
              {heroGame.again}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
