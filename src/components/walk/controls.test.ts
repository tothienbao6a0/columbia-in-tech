import { describe, expect, it } from 'vitest';
import { keyAction, type KeyContext } from './controls';

const top: KeyContext = { engaged: false, atTop: true, heroVisible: true, reduced: false, typing: false, modifier: false };
const scrolled: KeyContext = { ...top, atTop: false };

describe('hero keys', () => {
  it('jumps on Space at the top of the page instead of scrolling it', () => {
    expect(keyAction(' ', top)).toEqual({ action: 'jump', claim: true, engage: true });
  });
  it('leaves Space to the page once scrolled away, unless the visitor is playing', () => {
    expect(keyAction(' ', scrolled).claim).toBe(false);
    expect(keyAction(' ', { ...scrolled, engaged: true }).action).toBe('jump');
  });
  it('steers with WASD (any case) and the arrows at the top', () => {
    for (const k of ['w', 'A', 's', 'D', 'ArrowUp', 'ArrowLeft', 'ArrowRight']) expect(keyAction(k, top).action).toBe('steer');
  });
  it('lets ArrowDown scroll the page until the visitor is playing', () => {
    expect(keyAction('ArrowDown', top).claim).toBe(false);
    expect(keyAction('ArrowDown', { ...top, engaged: true }).action).toBe('steer');
  });
  it('sprints on Shift without stealing it from the page', () => {
    expect(keyAction('Shift', top)).toEqual({ action: 'sprint', claim: false, engage: false });
  });
  it('never takes keys while typing, with a shortcut held, off screen, or with reduced motion', () => {
    for (const c of [{ typing: true }, { modifier: true }, { heroVisible: false }, { reduced: true }])
      for (const k of [' ', 'w', 'ArrowUp']) expect(keyAction(k, { ...top, engaged: true, ...c }).claim).toBe(false);
  });
});
