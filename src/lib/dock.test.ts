import { describe, expect, it } from 'vitest';
import { DOCK_AT, HERO_GAP, dockMode, heroLift, joinReached } from './dock';

describe('dockMode', () => {
  it('stays the hero’s button at the top and until the threshold', () => {
    expect(dockMode(0, 900)).toBe('hero');
    expect(dockMode(900 * DOCK_AT, 900)).toBe('hero');
  });
  it('becomes the dock once the page has scrolled past it', () => {
    expect(dockMode(900 * DOCK_AT + 1, 900)).toBe('dock');
    expect(dockMode(5000, 900)).toBe('dock');
  });
});

describe('joinReached', () => {
  it('is reached when the closing row is on screen', () => {
    expect(joinReached({ isIntersecting: true, top: 400 })).toBe(true);
  });
  it('stays reached once the row has scrolled above the screen', () => {
    expect(joinReached({ isIntersecting: false, top: -200 })).toBe(true);
  });
  it('is not reached while the row is still below', () => {
    expect(joinReached({ isIntersecting: false, top: 1400 })).toBe(false);
  });
});

describe('heroLift', () => {
  it('lifts the button to sit one gap under the planet', () => {
    expect(heroLift(611, 830)).toBe(830 - 611 - HERO_GAP);
  });
  it('never pushes the button below its dock spot on a short screen', () => {
    expect(heroLift(800, 790)).toBe(0);
  });
  it('rounds to whole pixels', () => {
    expect(heroLift(600.4, 700.9, 0)).toBe(101);
  });
});
