import { describe, expect, it } from 'vitest';
import { HUB, LETTERS, PLAN, isBlocked } from './layout';
import { LOOP, onLoop } from './world';

describe('Morningside layout', () => {
  it('blocks inside a building, but not the far side of the planet from it', () => {
    const truck = PLAN.find((p) => p.prop === 'foodTruck')!;
    expect(isBlocked(onLoop(truck.s, truck.offset).dir)).toBe(true);
    // The antipode projects onto the truck's footprint; it is open road on Morningside.
    expect(isBlocked(onLoop(truck.s + LOOP / 2, -truck.offset).dir)).toBe(false);
    const low = PLAN.find((p) => p.prop === 'lowLibrary')!;
    expect(isBlocked(onLoop(low.s + LOOP / 2, -low.offset).dir)).toBe(false);
  });

  it('keeps every letter and the delivery spot on open ground', () => {
    expect(isBlocked(onLoop(HUB.s, HUB.offset).dir)).toBe(false);
    for (const l of LETTERS) expect(isBlocked(onLoop(l.s, l.offset).dir)).toBe(false);
  });
});
