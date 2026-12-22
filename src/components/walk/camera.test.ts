import { describe, expect, it } from 'vitest';
import { CAM, CHASE, FEEL, SHAKE, chaseRig, fadeShake, shakeAt, PERCH, bankStep, createPerch, gazePitch, horizonY, perchRig, streetPitch, swayAt, yawRate, type V3 } from './camera';

const up: V3 = [0, 1, 0];
const fwd: V3 = [0, 0, -1];
const right: V3 = [-fwd[2] * up[1] + fwd[1] * up[2], fwd[2] * up[0] - fwd[0] * up[2], fwd[0] * up[1] - fwd[1] * up[0]]; // fwd × up = (1,0,0)

describe('camera feel', () => {
  it('reads a turn toward the right as positive and its size per second', () => {
    const a = 0.1;
    const next: V3 = [fwd[0] * Math.cos(a) + right[0] * Math.sin(a), 0, fwd[2] * Math.cos(a) + right[2] * Math.sin(a)];
    expect(yawRate(fwd, next, up, 0.1)).toBeCloseTo(1, 5);
    const left: V3 = [-next[0], 0, next[2]];
    expect(yawRate(fwd, left, up, 0.1)).toBeCloseTo(-1, 5);
    expect(yawRate(fwd, fwd, up, 0.016)).toBeCloseTo(0, 9);
    expect(yawRate(fwd, next, up, 0)).toBe(0);
  });
  it('banks into a turn, eases there, and never past the cap', () => {
    let roll = 0;
    for (let i = 0; i < 300; i++) roll = bankStep(roll, 1, 1 / 60);
    expect(roll).toBeCloseTo(-FEEL.bank, 3);
    for (let i = 0; i < 300; i++) roll = bankStep(roll, 50, 1 / 60);
    expect(roll).toBeCloseTo(-FEEL.maxBank, 3);
    for (let i = 0; i < 600; i++) roll = bankStep(roll, 0, 1 / 60);
    expect(Math.abs(roll)).toBeLessThan(1e-4);
  });
  it('sways only while walking, within a couple of centimetres', () => {
    expect(swayAt(1.3, 0)).toBe(0);
    for (let s = 0; s < 7; s += 0.1) expect(Math.abs(swayAt(s, 1))).toBeLessThanOrEqual(FEEL.sway + 1e-12);
  });
});

describe('the chase', () => {
  const out = { back: 0, up: 0, lookUp: 0, fov: 0 };
  it('leaves the lope the page opens on exactly as it was', () => {
    expect(chaseRig(CHASE.from, 1, out)).toEqual({ back: 0, up: 0, lookUp: 0, fov: 0 });
  });
  it('drops, closes in and widens with speed, but stays above the road', () => {
    let last = 0;
    for (let v = 8; v < 30; v++) {
      expect(chaseRig(v, 0.5, out).fov).toBeGreaterThanOrEqual(last);
      last = out.fov;
      expect(CAM.up + out.up).toBeGreaterThan(1);
    }
    expect(CAM.fov + chaseRig(40, 1, out).fov).toBeLessThan(72);
  });
  it('a knock is brief and small', () => {
    let k = 1;
    for (let t = 0; t < 0.6; t += 1 / 60) k = fadeShake(k, 1 / 60);
    expect(k).toBeLessThan(0.02);
    const s = shakeAt(1, 2.3, { x: 0, y: 0 });
    expect(Math.hypot(s.x, s.y)).toBeLessThanOrEqual(SHAKE.most * 1.2);
  });
});

describe('the camera off the street', () => {
  it('changes nothing on the street', () => {
    expect(perchRig(0, 0, createPerch())).toEqual({ back: 0, up: 0, ahead: 0, lookUp: 0 });
    expect(perchRig(PERCH.from, 0, createPerch())).toEqual({ back: 0, up: 0, ahead: 0, lookUp: 0 });
    expect(gazePitch(createPerch())).toBeGreaterThan(0); // at street level it looks up at the buildings
  });
  it('on a roof, rises and looks down over the edge instead of into the sky', () => {
    const roof = perchRig(15, 0, createPerch());
    expect(roof.up).toBeCloseTo(PERCH.up, 9);
    expect(gazePitch(roof)).toBeLessThan(-0.15); // tipped down, ~−15°
    expect(gazePitch(roof)).toBeGreaterThan(-0.5); // not at its own feet
    // Eases in: no jump at any height on the way up.
    const r = createPerch();
    let prev = gazePitch(perchRig(0, 0, r));
    for (let a = 0.25; a <= 16; a += 0.25) {
      const g = gazePitch(perchRig(a, 0, r));
      expect(Math.abs(g - prev)).toBeLessThan(0.03);
      prev = g;
    }
  });
  it('backs off a wall it climbs, and lower its gaze toward the lion', () => {
    const climb = perchRig(1, 1, createPerch());
    expect(CAM.back + climb.back).toBeGreaterThan(CAM.back + 2);
    expect(gazePitch(climb)).toBeLessThan(gazePitch(createPerch()));
  });
  it('writes into the rig it is given', () => {
    const r = createPerch();
    expect(perchRig(8, 0.5, r)).toBe(r);
  });
});

describe('camera clearance', () => {
  it('rises over something behind the lion instead of pulling in', async () => {
    const { CLEAR, clearance } = await import('./camera');
    expect(clearance([], 5)).toBe(0); // nothing there
    expect(clearance([{ bottom: 0, top: 3 }], 5)).toBe(0); // already above it
    const r = clearance([{ bottom: 0, top: 9 }], 5);
    expect(r).toBeCloseTo(9 + CLEAR.margin - 5, 9); // just over its top
    expect(clearance([{ bottom: 0, top: 30 }], 5)).toBeNull(); // a tower: too tall, pull in instead
    expect(clearance([{ bottom: 12, top: 14 }], 5)).toBe(0); // an overhang above the camera is not in the way
  });
});

describe('street framing', () => {
  it('puts the horizon in the lower third, not at the frame’s foot: the street, not two-thirds sky', () => {
    // At 1.4 m up gazing +10° it sat 89% of the way down a desktop frame.
    const y = horizonY(130, CAM.up, streetPitch(16 / 10), CAM.fov);
    expect(y).toBeGreaterThan(0.66);
    expect(y).toBeLessThan(0.8);
    expect(streetPitch(16 / 10)).toBeGreaterThan(0); // still looking up at the buildings
  });
  it('keeps the phone framing it had: closer, higher, tipped down', () => {
    expect(streetPitch(390 / 844)).toBeCloseTo(Math.atan2(1.2 - 2.3, 10 + 6.4 * (1 - 0.28)), 9);
    expect(streetPitch(1)).toBeCloseTo(streetPitch(16 / 10), 12); // square and wider frame alike
  });
  it('reads the horizon at the frame’s centre for a level gaze from the ground', () => {
    expect(horizonY(130, 0, 0, 47)).toBeCloseTo(0.5, 9);
  });
});

