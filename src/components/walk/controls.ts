/*
 * Which keys the hero world takes from the page. The world is a hero on a
 * scrolling page, so it only claims keys while it has the visitor: at the top
 * of the page with the hero in view, or once they have started playing. A
 * claimed key is prevented (no page scroll); everything else is left alone.
 */
export type KeyContext = {
  /** The visitor has played since the page last scrolled away. */
  engaged: boolean;
  /** The page is scrolled to (near) the top, so the hero fills the view. */
  atTop: boolean;
  heroVisible: boolean;
  reduced: boolean;
  /** Focus is in a text field. */
  typing: boolean;
  /** Focus is on a button, as it is after a click on the sound button: Space is the button's, the rest still play. */
  onButton?: boolean;
  /** Cmd, Ctrl or Alt is held: a browser shortcut, never ours. */
  modifier: boolean;
};

export type KeyAction = { action: 'ignore' | 'steer' | 'jump' | 'sprint' | 'roar' | 'greet' | 'swipe' | 'dodge'; claim: boolean; engage: boolean };

const IGNORE: KeyAction = { action: 'ignore', claim: false, engage: false };
const STEER = ['w', 'a', 's', 'd'];

/** What a key press (KeyboardEvent.key, any case) does in this context. */
export function keyAction(key: string, c: KeyContext): KeyAction {
  const k = key.toLowerCase();
  if (c.reduced || !c.heroVisible || c.typing || c.modifier) return IGNORE;
  if (k === 'shift') return { action: 'sprint', claim: false, engage: false };
  if (STEER.includes(k)) return { action: 'steer', claim: true, engage: true };
  const live = c.engaged || c.atTop;
  if (k === ' ' || k === 'spacebar') return live && !c.onButton ? { action: 'jump', claim: true, engage: true } : IGNORE;
  if (k === 'e') return { action: 'roar', claim: false, engage: true };
  // The rest only once they are playing: a letter typed at the page is not a blow.
  if (k === 'f') return { action: 'greet', claim: false, engage: true };
  if (k === 'j') return { action: 'swipe', claim: false, engage: true };
  if (k === 'q' || k === 'k') return { action: 'dodge', claim: false, engage: true };
  if (k === 'arrowup' || k === 'arrowleft' || k === 'arrowright') return live ? { action: 'steer', claim: true, engage: true } : IGNORE;
  // Down is how people leave the hero: it scrolls until they have started playing.
  if (k === 'arrowdown') return c.engaged ? { action: 'steer', claim: true, engage: false } : IGNORE;
  return IGNORE;
}
