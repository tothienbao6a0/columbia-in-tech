import { describe, expect, it } from 'vitest';
import { HOLD, LINE, LINES, pickCheek, pickLine, turnToHold, SOAR, breathAt, soarRig, ARM, HANG, MEET, createArm, hangFor, knockArm, lagAt, meetAt, stepArm, tempoAt, CAM, CHASE, FEEL, SHAKE, chaseRig, fadeShake, shakeAt, PERCH, bankStep, createPerch, gazePitch, horizonY, perchRig, streetPitch, swayAt, yawRate, type V3 } from './camera';

const up: V3 = [0, 1, 0];
const fwd: V3 = [0, 0, -1];
const right: V3 = [-fwd[2] * up[1] + fwd[1] * up[2], fwd[2] * up[0] - fwd[0] * up[2], fwd[0] * up[1] - fwd[1] * up[0]]; // fwd × up = (1,0,0)

describe('among the steel', () => {
  it('stays where it is while that is clear, and goes back to the first only once it has been clear a while', () => {
    expect(pickLine(() => 1, 0, 0)).toBe(0);
    expect(pickLine(() => 1, 3, 0.1)).toBe(3);
    expect(pickLine(() => 1, 3, LINE.settle)).toBe(0);
  });
  it('takes the nearest clear place, or the clearest there is', () => {
    const to = pickLine((i) => (i === 2 || i === 11 ? 1 : 0.3), 0, 0);
    expect(to).toBe(2);
    expect(pickLine((i) => (i === 5 ? 0.8 : 0.2), 0, 0)).toBe(5);
    expect(pickLine(() => 0.2, 4, 0)).toBe(4);
    for (let i = 0; i < LINES.length; i++) expect(pickLine((j) => (j === i ? 1 : 0), 0, 0)).toBe(i);
  });
  it('turns after him only when he nears the edge of the picture', () => {
    expect(turnToHold(0.2, 0.5)).toBe(0);
    expect(turnToHold(0.9, 0.5)).toBeCloseTo(0.9 - 0.5 * HOLD);
  });
});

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
    expect(CAM.fov + chaseRig(40, 1, out).fov).toBeLessThan(76);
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
    expect(perchRig(0, 0, 0, createPerch())).toEqual({ back: 0, up: 0, ahead: 0, lookUp: 0, yaw: 0 });
    expect(perchRig(PERCH.from, 0, 0, createPerch())).toEqual({ back: 0, up: 0, ahead: 0, lookUp: 0, yaw: 0 });
    expect(gazePitch(createPerch())).toBeGreaterThan(0); // at street level it looks up at the buildings
  });
  it('on a roof, rises and looks down over the edge instead of into the sky', () => {
    const roof = perchRig(15, 0, 0, createPerch());
    expect(roof.up).toBeCloseTo(PERCH.up, 9);
    expect(gazePitch(roof)).toBeLessThan(-0.15); // tipped down, ~−15°
    expect(gazePitch(roof)).toBeGreaterThan(-0.5); // not at its own feet
    // Eases in: no jump at any height on the way up.
    const r = createPerch();
    let prev = gazePitch(perchRig(0, 0, 0, r));
    for (let a = 0.25; a <= 16; a += 0.25) {
      const g = gazePitch(perchRig(a, 0, 0, r));
      expect(Math.abs(g - prev)).toBeLessThan(0.03);
      prev = g;
    }
  });
  it('climbing, pulls out and swings round to look along the wall: up it from the foot, down over the edge at the top', () => {
    const foot = perchRig(1, 1, 12, createPerch()), top = perchRig(13, 1, 0.5, createPerch());
    expect(CAM.back + foot.back).toBeGreaterThan(CAM.back + 2);
    expect(foot.yaw).toBeGreaterThan(0.8); // over 45°: the wall runs away from the eye instead of filling it
    expect(foot.yaw).toBeLessThan(1.2); // and never edge-on to it, or inside it
    expect(gazePitch(foot)).toBeGreaterThan(0.1);
    expect(gazePitch(top)).toBeLessThan(-0.1);
    let prev = gazePitch(foot);
    for (let d = 12; d >= 0; d -= 0.25) {
      const g = gazePitch(perchRig(13 - d, 1, d, createPerch()));
      expect(Math.abs(g - prev)).toBeLessThan(0.04);
      prev = g;
    }
  });
  it('writes into the rig it is given', () => {
    const r = createPerch();
    expect(perchRig(8, 0.5, 0, r)).toBe(r);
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


describe('meeting him', () => {
  it('holds in front for the roar, comes round, and hurries for a visitor who is already off', () => {
    expect(meetAt(0)).toBe(1);
    expect(meetAt(MEET.hold - 0.01)).toBe(1);
    expect(meetAt(MEET.hold + MEET.swing)).toBe(0);
    expect(meetAt(0.3 + MEET.cut, 0.3)).toBe(0);
    expect(meetAt(0.3 + MEET.cut / 2, 0.3)).toBeCloseTo(0.5, 6);
    // Taking over once it has begun to swing does not send it back.
    expect(meetAt(MEET.hold + 0.5, MEET.hold + 0.4)).toBe(meetAt(MEET.hold + 0.5));
  });
});

describe('the top of a climb', () => {
  it('hangs only over something tall, and gives the time back smoothly', () => {
    expect(hangFor(HANG.from)).toBe(0);
    expect(hangFor(HANG.full)).toBe(1);
    expect(tempoAt(0.3, 0)).toBe(1);
    expect(tempoAt(0.3, 1)).toBeCloseTo(HANG.slow, 6);
    expect(tempoAt(5, 1)).toBe(1);
    let prev = 1;
    for (let t = 0; t < 1.2; t += 1 / 120) {
      const k = tempoAt(t, 1);
      expect(k).toBeGreaterThanOrEqual(HANG.slow - 1e-9);
      expect(Math.abs(k - prev)).toBeLessThan(0.13);
      prev = k;
    }
    expect(prev).toBe(1);
  });
});

describe('the sprung arm', () => {
  it('drops under a landing, comes back past level once, and settles within half a second or so', () => {
    const a = createArm(), out = { dip: 0, lens: 0 };
    knockArm(a, ARM.land, 80);
    let low = 0, wide = 0;
    for (let t = 0; t < 0.8; t += 1 / 60) {
      stepArm(a, 1 / 60, out);
      low = Math.min(low, out.dip);
      wide = Math.max(wide, out.lens);
    }
    expect(low).toBeLessThan(-0.15);
    expect(low).toBeGreaterThanOrEqual(-ARM.most);
    expect(wide).toBeLessThanOrEqual(ARM.lens);
    expect(Math.abs(out.dip)).toBeLessThan(0.01);
  });
  it('lets him get away and catches up, within a metre or two', () => {
    expect(lagAt(15, 15)).toBe(0);
    expect(lagAt(15, 0)).toBeLessThanOrEqual(1.5);
    expect(lagAt(15, 11)).toBeGreaterThan(0.4);
    expect(lagAt(0, 15)).toBeGreaterThanOrEqual(-0.7);
  });
});

it('on the wind the camera falls back and looks down, and does nothing on the ground', () => {
  const p = createPerch(), c = { back: 0, up: 0, lookUp: 0, fov: 0 };
  soarRig(0, p, c);
  expect([p.back, p.up, c.fov]).toEqual([0, 0, 0]);
  soarRig(1, p, c);
  expect(p.back).toBe(SOAR.back);
  expect(p.lookUp).toBeLessThan(-1);
});

it('comes round to see a held roar coming, not for a tap and not at a run', () => {
  expect(breathAt(-1, 0)).toBe(0);
  expect(breathAt(0.15, 0)).toBe(0);
  expect(breathAt(1, 0)).toBe(1);
  expect(breathAt(1, 12)).toBe(0);
});

it('a roar beside a wall is seen from the side with room, or from behind when there is none', () => {
  const only = (clear: number) => (side: number) => (side === clear ? 1 : 0.4);
  expect(pickCheek(() => 1, 1)).toBe(1);
  expect(pickCheek(() => 1, -1)).toBe(-1);
  expect(pickCheek(only(-1), 1)).toBe(-1);
  expect(pickCheek(only(1), -1)).toBe(1);
  expect(pickCheek(() => 0.9, 1)).toBe(0);
});
