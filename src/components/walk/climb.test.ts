import { describe, expect, it } from 'vitest';
import { BODY, createBody, floorOf, leapHeight, leapPhase, leapPower, stepBody, vaultSpeed, wallOf, type Around, type Beat, type BodyInput } from './climb';

const dt = 1 / 60;
const flat: Around = { floor: 0, wall: null, ahead: null, beside: 0, sprung: false, rail: false, lift: 0 };
const rest: BodyInput = { onward: false, pushing: false, speed: 0, press: false, held: false };

function body() {
  const b = createBody(), beats: Beat[] = [];
  return {
    b,
    beats,
    kinds: () => beats.map((x) => x.kind),
    step: (at: Partial<Around> = {}, i: Partial<BodyInput> = {}, n = 1, each?: () => void) => {
      for (let k = 0; k < n; k++) {
        stepBody(b, { ...flat, ...at }, { ...rest, ...i, press: !!i.press && k === 0 }, dt, beats);
        each?.();
      }
    },
  };
}

describe('the ground and the walls', () => {
  it('reads stairs as floor and a façade as a wall, and walks under an arch', () => {
    const spans = [{ bottom: 0, top: 0.3 }, { bottom: 0, top: 12 }];
    expect(floorOf(spans, 0)).toBeCloseTo(0.3);
    expect(wallOf(spans, 0)).toBe(12);
    expect(wallOf([{ bottom: 3, top: 3.6 }], 0)).toBeNull();
  });
  it('walks up a stair without leaving the ground', () => {
    const l = body();
    l.step({ floor: 0.3 }, { onward: true }, 30);
    expect(l.b.alt).toBeCloseTo(0.3, 2);
    expect(l.beats).toEqual([]);
  });
  it('falls off a roof and lands, saying how hard', () => {
    const l = body();
    l.b.alt = 10;
    l.step({}, {}, 240);
    expect(l.b.alt).toBe(0);
    expect(l.b.airborne).toBe(false);
    expect(l.beats).toHaveLength(1);
    expect((l.beats[0] as { speed: number }).speed).toBeCloseTo(Math.sqrt(2 * BODY.fall * 10), 0);
  });
});

describe('leaping', () => {
  it('crouches for a moment, leaves, peaks where its take-off speed says, and lands', () => {
    const l = body();
    let peak = 0;
    l.step({}, { press: true, held: true }, 1);
    expect(l.b.airborne).toBe(false); // the crouch
    l.step({}, { held: true }, 120, () => (peak = Math.max(peak, l.b.alt)));
    expect(peak).toBeCloseTo(leapHeight(BODY.pounce[0]), 0);
    expect(l.kinds()).toEqual(['pounce', 'land']);
  });
  it('runs its phase from 0 to 1 once, whatever the leap', () => {
    const l = body();
    l.step({}, { press: true, held: true }, 1);
    let last = -1, most = 0;
    for (let i = 0; i < 120 && !l.kinds().includes('land'); i++) {
      l.step({}, { held: true });
      const p = leapPhase(l.b);
      if (l.b.airborne) {
        expect(p).toBeGreaterThanOrEqual(last);
        expect(p).toBeLessThanOrEqual(1);
        last = p;
        most = p;
      }
    }
    expect(most).toBeGreaterThan(0.8);
    expect(leapPhase(l.b)).toBe(-1);
    expect(leapPower(l.b)).toBeGreaterThan(0.4);
  });
  it('vaults what is in its path at a run, clears it, and leaves a tall wall to climbing', () => {
    const l = body();
    l.step({ ahead: 1.45 }, { onward: true, speed: 10 });
    expect(l.kinds()).toEqual(['vault']);
    let peak = 0;
    l.step({}, { onward: true, speed: 10 }, 60, () => (peak = Math.max(peak, l.b.alt)));
    expect(peak).toBeGreaterThan(1.45);
    expect(vaultSpeed(1.45)).toBeLessThan(BODY.pounce[0]); // a hop, not a pounce
    const slow = body(), tall = body();
    slow.step({ ahead: 1.45 }, { onward: true, speed: 2 });
    tall.step({ ahead: 8 }, { onward: true, speed: 10 });
    expect([...slow.beats, ...tall.beats]).toEqual([]);
  });
  it('is thrown back up by a car roof, higher with the key held', () => {
    const top = (held: boolean) => {
      const l = body();
      l.b.alt = 3;
      let peak = 0;
      while (!l.kinds().includes('bounce')) l.step({ floor: 1.45, sprung: true }, { held });
      l.step({ floor: 1.45 }, { held }, 30, () => (peak = Math.max(peak, l.b.alt)));
      return peak;
    };
    expect(top(false)).toBeGreaterThan(2);
    expect(top(true)).toBeGreaterThan(top(false) + 1);
  });
});

describe('the wind, the springs and the water', () => {
  const drop = (held: boolean, from = 30) => {
    const l = body();
    l.b.alt = from;
    let t = 0, soar = 0;
    while (!l.kinds().includes('land') && t < 20) l.step({}, { held }), (t += dt), (soar = Math.max(soar, l.b.soar));
    return { t, soar, land: l.beats.find((b) => b.kind === 'land') as { speed: number; drop: number } };
  };
  it('hangs on the wind with the key held, plunges without it, and knows how far it came', () => {
    const glide = drop(true), plunge = drop(false);
    expect(glide.t).toBeGreaterThan(plunge.t * 1.7);
    expect(glide.soar).toBeGreaterThan(0.95);
    expect(glide.land.speed).toBeLessThan(BODY.soarFall + 6);
    expect(plunge.land.speed).toBeLessThanOrEqual(BODY.most);
    expect(glide.land.drop).toBeCloseTo(30, 0);
    expect(drop(true, 2).soar).toBeLessThan(0.05); // an ordinary leap is an ordinary leap
  });
  it('goes higher off each spring in a row, until it touches the ground', () => {
    const l = body(), tops: number[] = [];
    l.b.alt = 4;
    for (let k = 0; k < 4; k++) {
      let peak = 0;
      const n = l.beats.length;
      while (l.beats.length === n) l.step({ floor: 1, sprung: true }, { held: true });
      while (l.b.vAlt > 0) l.step({ floor: 1 }, { held: true }), (peak = l.b.alt);
      tops.push(peak);
    }
    expect(tops[1]).toBeGreaterThan(tops[0] + 0.8);
    expect(tops[2]).toBeGreaterThan(tops[1] + 0.8);
    expect(tops[3]).toBeCloseTo(tops[2], 0);
    l.step({}, {}, 300);
    expect(l.b.springs).toBe(0);
  });
  it('is thrown up by the water once, not held in it', () => {
    const l = body();
    l.step({ lift: 21 });
    l.step({ lift: 21 }, {}, 5);
    expect(l.kinds()).toEqual(['geyser']);
    let top = 0;
    l.step({}, {}, 200, () => (top = Math.max(top, l.b.alt)));
    expect(top).toBeGreaterThan(7);
  });
});

describe('walls', () => {
  it('takes its run up with it, hauls on from there, and bursts over the top', () => {
    const l = body();
    l.step({ wall: 12 }, { onward: true, pushing: true, speed: 14 }, 20);
    const fast = l.b.alt;
    expect(fast).toBeGreaterThan(3); // a third of a second
    let peak = 0;
    for (let i = 0; i < 300 && !l.kinds().includes('land'); i++) {
      // As the host sees it: within a step of the top the wall is no longer one, and the roof is what is underneath.
      const roof = [{ bottom: 0, top: 12 }];
      l.step({ wall: wallOf(roof, l.b.alt), floor: floorOf(roof, l.b.alt) }, { onward: true, pushing: true, speed: 10 });
      peak = Math.max(peak, l.b.alt);
    }
    expect(l.kinds()).toEqual(['wall', 'crest', 'land']);
    expect(peak).toBeGreaterThan(12.2);
    expect(l.b.alt).toBeCloseTo(12, 5);
  });
  it('drops off when it stops pushing, and leaps off when told to', () => {
    const l = body();
    l.step({ wall: 12 }, { pushing: true, speed: 8 }, 30);
    const high = l.b.alt;
    l.step({ wall: 12 }, {}, 5);
    expect(l.b.alt).toBeLessThan(high);
    const k = body();
    k.step({ wall: 12 }, { pushing: true, speed: 8 }, 30);
    k.step({ wall: 12 }, { pushing: true, speed: 8, press: true });
    expect(k.beats.at(-1)).toEqual({ kind: 'kick', side: 0 });
    expect(k.b.vAlt).toBeCloseTo(BODY.kickUp, 6);
  });
});
