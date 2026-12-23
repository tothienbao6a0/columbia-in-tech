/*
 * The few words laid over the world while you play: the keys, each gone once
 * it is used, and on a touch screen the two buttons and how to steer. Nothing
 * here keeps count: the city answers, not the page.
 */
import { heroGame } from '@/data/site';
import { cn } from '@/lib/utils';

/** What a visitor can do, by name. */
export type Verb = keyof typeof heroGame.keys;

const PILL = 'rounded-full bg-white/75 text-[#13284b] shadow-[0_1px_2px_rgb(19_40_75/0.12),0_6px_20px_-8px_rgb(19_40_75/0.3)] backdrop-blur-md';
const BUTTON = 'cursor-pointer select-none transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#13284b]';

type Press = (down: boolean) => void;
/** A button held like a key: it is down from the touch until the finger lifts, or slides off it. */
const held = (on: Press) => ({ onPointerDown: () => on(true), onPointerUp: () => on(false), onPointerCancel: () => on(false), onPointerLeave: () => on(false) });

/** `keys`: the ones not used yet. */
export default function Hud({ keys, touch, onLeap, onRoar, onAct }: { keys: readonly Verb[]; touch: boolean; onLeap: Press; onRoar: Press; onAct: Press }) {
  return (
    <>
      {!touch && keys.length > 0 && (
        <ul className="pointer-events-none absolute bottom-6 left-1/2 z-10 flex -translate-x-1/2 gap-2 text-[14px] whitespace-nowrap">
          {keys.map((k) => (
            <li key={k} className={cn('flex h-10 items-center gap-2 px-4', PILL)}>
              <span className="rounded-md bg-[#13284b]/10 px-1.5 py-0.5">{heroGame.keys[k].key}</span>
              {heroGame.keys[k].does}
            </li>
          ))}
        </ul>
      )}
      {touch && keys.includes('run') && <p className={cn('pointer-events-none absolute bottom-40 left-1/2 z-10 flex h-10 -translate-x-1/2 items-center px-4 text-[14px] whitespace-nowrap', PILL)}>{heroGame.steer}</p>}

      {touch && (
        <div className="absolute right-4 bottom-[76px] z-10 flex items-end gap-3 text-[15px]">
          <button type="button" className={cn('size-16', PILL, BUTTON)} {...held(onRoar)}>
            {heroGame.keys.roar.does}
          </button>
          <button type="button" className={cn('size-16', PILL, BUTTON)} {...held(onAct)}>
            {keys.includes('greet') ? heroGame.touchGreet : heroGame.keys.swipe.does}
          </button>
          <button type="button" className={cn('size-20', PILL, BUTTON)} onPointerDown={() => onLeap(true)} onPointerUp={() => onLeap(false)} onPointerCancel={() => onLeap(false)} onPointerLeave={() => onLeap(false)}>
            {heroGame.keys.pounce.does}
          </button>
        </div>
      )}
    </>
  );
}
