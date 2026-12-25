import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

// layout.ts (via life.ts and soul.ts) imports '@/data/site'.
vi.mock('@/data/site', () => import('../../data/site'));

import { gait, newPose, rng } from './life-motion';
import { createLife } from './life';
import {
  ACCENTS,
  BLAZERS,
  BODY,
  COATS,
  DENIM,
  DRESSES,
  HAIRSTYLES,
  HAIR_GREY,
  KNITS,
  PUSH,
  SHIRTS,
  SKIN,
  TROUSERS,
  WHO,
  armReach,
  armTo,
  beat,
  createRig,
  crown,
  gesture,
  greying,
  headHeight,
  holdArms,
  newAct,
  newBody,
  pickAppearance,
  shade,
  stance,
  toChest,
  type Appearance,
} from './person';
import { createSoul } from './soul';

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const chroma = (hex: string) => Math.max(...rgb(hex)) - Math.min(...rgb(hex));
const crowd = (n: number, seed = 1, opts = {}) => {
  const r = rng(seed);
  return Array.from({ length: n }, () => pickAppearance(r, opts));
};

describe('appearance', () => {
  it('is the same person for the same seed, and a different one for another', () => {
    expect(pickAppearance(rng(42))).toEqual(pickAppearance(rng(42)));
    expect(pickAppearance(rng(42))).not.toEqual(pickAppearance(rng(43)));
  });

  it('draws the same number of values whoever comes out, so one pick never reshuffles the next', () => {
    const counts = new Set<number>();
    for (let seed = 0; seed < 40; seed++) {
      let used = 0;
      const base = rng(seed);
      pickAppearance(() => (used++, base()), { hands: seed % 3 !== 0, back: seed % 5 !== 0 });
      counts.add(used);
    }
    expect(counts.size).toBe(1);
  });

  it('a crowd is varied: every hairstyle (but the busker’s brim), every top and bottom, all skin tones', () => {
    const people = crowd(400);
    for (const style of HAIRSTYLES.filter((s) => s !== 'brim')) expect(people.some((p) => p.hairStyle === style)).toBe(true);
    for (const top of ['coat', 'blazer', 'sweater', 'shirt', 'dress']) expect(people.some((p) => p.top === top)).toBe(true);
    for (const bottom of ['trousers', 'jeans', 'skirt']) expect(people.some((p) => p.bottom === bottom)).toBe(true);
    for (const skin of SKIN) expect(people.some((p) => p.skin === skin)).toBe(true);
    for (const key of ['satchel', 'tote', 'long', 'coffee', 'phone', 'umbrella', 'scarf', 'glasses', 'beard'] as const)
      expect(people.filter((p) => p[key]).length).toBeGreaterThan(8);
    const heights = people.map((p) => p.h);
    expect(Math.min(...heights)).toBeLessThan(1.62);
    expect(Math.max(...heights)).toBeGreaterThan(1.86);
  });

  it('nobody is dealt a student: no books, hoodies, sweatshirts or shorts, and a backpack is the exception', () => {
    const people = crowd(400, 21);
    for (const p of people) {
      expect(p.book).toBe(false);
      expect(['hoodie', 'sweatshirt']).not.toContain(p.top);
      expect(p.bottom).not.toBe('shorts');
    }
    const share = (key: 'backpack' | 'satchel' | 'tote') => people.filter((p) => p[key]).length / people.length;
    expect(share('backpack')).toBeLessThan(0.1);
    expect(share('satchel') + share('tote')).toBeGreaterThan(4 * share('backpack'));
  });

  it('ages run from the late twenties to the late fifties, and hair greys with them', () => {
    const people = crowd(600, 13);
    const ages = people.map((p) => p.age);
    expect(Math.min(...ages)).toBeGreaterThanOrEqual(27);
    expect(Math.max(...ages)).toBeLessThan(60);
    expect(greying(30)).toBe(0);
    const grey = (ps: Appearance[]) => ps.filter((p) => HAIR_GREY.includes(p.hair)).length / ps.length;
    expect(grey(people.filter((p) => p.age < 36))).toBe(0);
    expect(grey(people.filter((p) => p.age > 50))).toBeGreaterThan(0.4);
    expect(grey(people)).toBeGreaterThan(0.15);
    expect(grey(people)).toBeLessThan(0.45);
  });

  it('the regulars span ages, builds, skin and clothes, and carry nothing from a campus', () => {
    const who: Partial<Appearance>[] = Object.values(WHO);
    const all = who.map((w) => ({ ...pickAppearance(rng(1), { hands: false, back: false }), ...w }));
    expect(all.some((p) => p.age < 35)).toBe(true);
    expect(all.filter((p) => p.age > 48).length).toBeGreaterThan(3);
    expect(all.filter((p) => HAIR_GREY.includes(p.hair)).length).toBeGreaterThan(3);
    expect(new Set(all.map((p) => p.skin)).size).toBeGreaterThan(5);
    for (const top of ['coat', 'blazer', 'sweater', 'shirt', 'dress']) expect(all.some((p) => p.top === top)).toBe(true);
    const builds = all.map((p) => p.build);
    expect(Math.max(...builds) - Math.min(...builds)).toBeGreaterThan(0.2);
    for (const p of all) {
      expect(p.backpack || p.book || p.headphones).toBe(false);
      expect(p.satchel && p.tote).toBe(false);
      if (p.top === 'dress') expect(p.bottomColor).toBe(p.topColor);
    }
  });

  it('skin runs from light to deep; clothes are muted, not neon', () => {
    const lum = SKIN.map(luminance);
    expect(Math.max(...lum) - Math.min(...lum)).toBeGreaterThan(0.55);
    for (const hex of [...COATS, ...BLAZERS, ...KNITS, ...SHIRTS, ...DRESSES, ...TROUSERS, ...DENIM, ...ACCENTS]) expect(chroma(hex)).toBeLessThan(0.6);
  });

  it('only carries what its hands and back are free for, and one thing per hand', () => {
    for (const p of crowd(200, 7, { hands: false, back: false })) {
      expect(p.coffee || p.phone || p.book || p.umbrella).toBe(false);
      expect(p.backpack || p.tote || p.satchel).toBe(false);
    }
    for (const p of crowd(200, 9)) {
      expect(Number(p.phone) + Number(p.book) + Number(p.umbrella)).toBeLessThanOrEqual(1);
      expect(Number(p.backpack) + Number(p.tote) + Number(p.satchel)).toBeLessThanOrEqual(1);
    }
  });

  it('dresses come as one piece', () => {
    for (const p of crowd(200, 3)) if (p.top === 'dress') expect(p.bottom === 'skirt' && p.bottomColor === p.topColor).toBe(true);
  });

  it('shades a colour toward black or white', () => {
    expect(shade('#808080', 0.5)).toBe('#404040');
    expect(shade('#808080', 2)).toBe('#ffffff');
    expect(shade('#8fc0e0', 1)).toBe('#8fc0e0');
    expect(luminance(shade('#8fc0e0', 0.82))).toBeLessThan(luminance('#8fc0e0'));
  });
});

describe('proportions', () => {
  it('the head is a sixth and a half of the height, and the crown lands at the height', () => {
    for (const h of [1.58, 1.75, 1.9]) {
      expect(headHeight(h)).toBeCloseTo(h / 6.5);
      expect(crown(h)).toBeGreaterThan(0.97 * h);
      expect(crown(h)).toBeLessThan(1.01 * h);
    }
    expect(headHeight(1.12, 1.3) / 1.12).toBeGreaterThan(1 / 5.2); // a child's head is larger
  });

  it('the legs are the ones the sitters and cyclists were solved for, reaching the ground', () => {
    expect(BODY.thigh + BODY.shin).toBeLessThan(BODY.hip);
    expect(BODY.hip - BODY.thigh - BODY.shin).toBeCloseTo(0.03); // the ankle, above the sole
  });

  it('a hanging arm ends at the hip, beside the body', () => {
    const [x, y, z] = armReach(1.75, 1, 1, 0, 0, 0);
    expect(y + (BODY.hip + BODY.waist) * 1.75).toBeGreaterThan(0.4 * 1.75);
    expect(y + (BODY.hip + BODY.waist) * 1.75).toBeLessThan(0.5 * 1.75);
    expect(x).toBeGreaterThan(0.1 * 1.75);
    expect(Math.abs(z)).toBeLessThan(1e-9);
    expect(armReach(1.75, 1, -1, 0, 0, 0)[0]).toBeCloseTo(-x);
  });
});

describe('hands', () => {
  const h = 1.75, mouth = crown(h) - 0.7 * headHeight(h) - (BODY.hip + BODY.waist) * h; // chest frame
  const chestY = (y: number) => y - (BODY.hip + BODY.waist) * h;
  const hand = (a: Appearance, act: Partial<ReturnType<typeof newAct>>, side: number) => {
    const p = gait(0.7, 1, newPose()), b = newBody();
    holdArms(a, p, b, { ...newAct(), ...act });
    return { at: armReach(h, 1, side, side > 0 ? p.armL : p.armR, side > 0 ? b.outL : b.outR, side > 0 ? p.elbowL : p.elbowR, side > 0 ? b.turnL : b.turnR), b };
  };
  const someone = (over: Partial<Appearance>) => ({ ...pickAppearance(rng(1), { hands: false, back: false }), h, build: 1, ...over });

  it('holds a coffee before the chest, and raises it to the mouth to sip', () => {
    const a = someone({ coffee: true });
    const { at: held } = hand(a, {}, -1);
    expect(held[2]).toBeGreaterThan(0.1 * h); // in front
    expect(held[1]).toBeGreaterThan(0.08 * h);
    expect(held[1]).toBeLessThan(mouth - 0.08 * h); // below the chin
    const { at: sip, b } = hand(a, { sip: 1 }, -1);
    expect(Math.hypot(sip[0], sip[1] - mouth, sip[2] - 0.1 * h)).toBeLessThan(0.06 * h);
    expect(b.sip).toBe(1);
    expect(b.headPitch).toBeLessThan(0.02); // the head tips back a little
  });

  it('checks a phone held up before the face, looking down at it', () => {
    const a = someone({ phone: true });
    const { at, b } = hand(a, { phone: 1 }, 1);
    expect(at[2]).toBeGreaterThan(0.12 * h);
    expect(at[1]).toBeGreaterThan(0.1 * h);
    expect(at[1]).toBeLessThan(mouth);
    expect(b.headPitch).toBeGreaterThan(0.4);
    const swinging = hand(a, { phone: 0 }, 1).at;
    expect(swinging[1]).toBeLessThan(at[1]); // otherwise it swings at the side
  });

  it('takes a call with the phone at the ear, by the side of the head', () => {
    const { at } = hand(someone({ phone: true }), { call: 1 }, 1);
    const ear = [0.38 * headHeight(h), chestY(crown(h) - 0.52 * headHeight(h))];
    expect(at[0]).toBeGreaterThan(ear[0]); // outside the head, not in it
    expect(Math.hypot(at[0] - ear[0], at[1] - ear[1], at[2])).toBeLessThan(0.08 * h);
  });

  it('holds a glass as it would a coffee', () => {
    for (const sip of [0, 1]) expect(hand(someone({ glass: true }), { sip }, -1).at).toEqual(hand(someone({ coffee: true }), { sip }, -1).at);
  });

  it('pushes a stroller with both hands on its bar', () => {
    for (const side of [1, -1]) {
      const { at } = hand(someone({}), { push: 1 }, side);
      expect(Math.hypot(at[0] - side * PUSH.x * h, at[1] - PUSH.y * h, at[2] - PUSH.z * h)).toBeLessThan(0.01 * h);
    }
  });

  it('rests a forearm on a café table, above the lap', () => {
    const { at } = hand(someone({ coffee: true }), { table: 1 }, 1);
    expect(at[1]).toBeGreaterThan(0.08 * h);
    expect(at[2]).toBeGreaterThan(0.15 * h);
  });

  it('reads an open book held in both hands, carries it closed against the chest', () => {
    const a = someone({ book: true });
    const l = hand(a, { read: 1 }, 1), r = hand(a, { read: 1 }, -1);
    expect(l.b.read).toBe(1);
    expect(l.at[2]).toBeGreaterThan(0.1 * h);
    expect(Math.abs(l.at[1] - r.at[1])).toBeLessThan(0.02 * h);
    expect(Math.abs(l.at[0] + r.at[0])).toBeLessThan(0.02 * h);
    const chest = hand(a, { read: 0 }, 1).at;
    expect(chest[0]).toBeLessThan(0.08 * h); // in across the body
    expect(chest[2]).toBeGreaterThan(0.05 * h);
  });

  it('holds a lead out in front on whichever side the dog is', () => {
    const a = someone({});
    for (const side of [1, -1]) {
      const { at } = hand(a, { lead: side }, side);
      expect(at[2]).toBeGreaterThan(0.08 * h);
      expect(Math.sign(at[0])).toBe(side);
    }
  });

  it('leaves free arms to the walk cycle', () => {
    const a = someone({});
    const p = gait(0.7, 1, newPose()), q = { ...p };
    holdArms(a, p, newBody(), newAct());
    expect(p).toEqual(q);
  });

  it('puts a hand on a point anywhere in reach, the rig’s own arm agreeing', () => {
    const out = { arm: 0, out: 0, elbow: 0 };
    for (const [side, x, y, z, turn] of [
      [1, 0.05, 0.3, 0.25, 0.5],
      [-1, 0.1, 0.12, 0.18, 0.4],
      [-1, -0.2, 0.2, 0.4, 0],
      [1, 0.25, 0.05, 0.3, 0.2],
    ]) {
      Object.assign(out, { arm: 0.5, out: 0, elbow: 1 });
      armTo(h, 1, side, x, y, z, out, turn, 40);
      const [hx, hy, hz] = armReach(h, 1, side, out.arm, out.out, out.elbow, turn);
      expect(Math.hypot(hx - x, hy - y, hz - z)).toBeLessThan(0.005);
      expect(out.elbow).toBeGreaterThanOrEqual(0);
    }
  });

  it('a cyclist’s hands reach the bars from a lean', () => {
    const c = toChest(h, 0.55, 0, 0.99, 0.56, { y: 0, z: 0 });
    const out = { arm: 0.9, out: 0, elbow: 0.5 }; // soul.ts's first guess; one frame's worth of steps
    armTo(h, 1, 1, 0.22, c.y, c.z, out, 0.1);
    const [, y, z] = armReach(h, 1, 1, out.arm, out.out, out.elbow, 0.1);
    expect(y).toBeCloseTo(c.y, 2);
    expect(z).toBeCloseTo(c.z, 2);
    expect(out.elbow).toBeGreaterThan(0.1); // soft, not locked
    // Back to the root frame: the chest pivot plus the point turned by the lean.
    const pivot = (BODY.hip + BODY.waist) * h;
    expect(pivot + c.y * Math.cos(0.55) - c.z * Math.sin(0.55)).toBeCloseTo(0.99, 6);
  });
});

describe('moving', () => {
  it('stands with the weight on one leg, moving it to the other now and then', () => {
    const p = newPose();
    let left = 0, right = 0;
    for (let t = 0; t < 120; t += 0.25) {
      stance(t, 1.3, p);
      expect(Math.abs(p.shift)).toBeLessThanOrEqual(0.028);
      expect(p.kneeL).toBeGreaterThanOrEqual(0);
      expect(p.kneeR).toBeGreaterThanOrEqual(0);
      if (p.shift > 0.02) {
        left++;
        expect(p.kneeR).toBeGreaterThan(p.kneeL); // the free knee softens
        expect(p.sway).toBeGreaterThan(0); // the standing hip rises
      }
      if (p.shift < -0.02) {
        right++;
        expect(p.kneeL).toBeGreaterThan(p.kneeR);
      }
    }
    expect(left).toBeGreaterThan(40);
    expect(right).toBeGreaterThan(40);
  });

  it('gestures only while talking, within reach', () => {
    const p = newPose(), b = newBody();
    gesture(3, 1, 0, -1, p, b);
    expect(p.elbowR).toBeLessThan(0.35);
    for (let t = 0; t < 30; t += 0.3) {
      gesture(t, 1, 1, -1, p, b);
      expect(p.elbowR).toBeGreaterThan(0.9);
      expect(p.elbowR).toBeLessThan(1.6);
      expect(b.outR).toBeGreaterThanOrEqual(0.04);
    }
  });

  it('beats on and off smoothly, on for about its duty', () => {
    let on = 0;
    const n = 2000;
    for (let i = 0; i < n; i++) {
      const v = beat((i / n) * 100, 0.3, 10, 0.3);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      on += v;
    }
    expect(on / n).toBeGreaterThan(0.27);
    expect(on / n).toBeLessThan(0.33);
  });
});

describe('the rig', () => {
  const draws = (a: Appearance) => {
    const log: string[] = [];
    const rig = createRig(THREE, (shape, color) => log.push(`${shape}:${color.getHexString()}`));
    return { log, rig, look: rig.dress(a) };
  };

  it('draws a look in the same parts and colours whatever the pose, so the first pass can count them', () => {
    const r = rng(11);
    for (let i = 0; i < 30; i++) {
      const a = { ...pickAppearance(r), ...(i % 5 === 0 ? { glass: true, coffee: false } : {}), ...(i % 7 === 0 ? { book: true, phone: false } : {}) };
      const { log, rig, look } = draws(a);
      const root = new THREE.Matrix4();
      rig.draw(look, root, gait(0.3, 1, newPose()), newBody());
      const first = log.splice(0);
      const p = stance(17, 2, newPose()), b = newBody();
      holdArms(a, p, b, { ...newAct(), phone: 1, sip: 1, read: 1, call: i % 2 });
      rig.draw(look, root, p, b);
      expect(log).toEqual(first);
      expect(first.length).toBeGreaterThan(34);
      expect(first.length).toBeLessThan(80);
    }
  });

  it('stands on the ground, the crown at about the height, and leaves the hands where armReach says', () => {
    const a = { ...pickAppearance(rng(5)), h: 1.8, build: 1, hairStyle: 'bald' as const, beard: false, headphones: false };
    const rig = createRig(THREE, () => {});
    const look = rig.dress(a);
    const p = newPose(), b = newBody();
    b.lean = 0;
    p.armL = 0.4;
    p.elbowL = 0.8;
    b.outL = 0.1;
    b.turnL = 0.5;
    rig.draw(look, new THREE.Matrix4(), p, b);
    const [x, y, z] = armReach(1.8, 1, 1, 0.4, 0.1, 0.8, 0.5);
    const handAt = rig.hand[0];
    expect(handAt.x).toBeCloseTo(x, 3);
    expect(handAt.y).toBeCloseTo(y + (BODY.hip + BODY.waist) * 1.8, 3);
    expect(handAt.z).toBeCloseTo(z, 3);
    const head = new THREE.Vector3().setFromMatrixPosition(rig.head);
    expect(head.y + 0.96 * headHeight(1.8)).toBeGreaterThan(0.97 * 1.8);
    expect(head.y + 0.96 * headHeight(1.8)).toBeLessThan(1.02 * 1.8);
  });
});

describe('the whole cast', () => {
  const ramp = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 255, 255, 255, 255]), 2, 1, THREE.RGBAFormat);

  it('stays within its budget: under 4000 instances, five meshes for life and six for soul', () => {
    for (const small of [false, true]) {
      const life = createLife(THREE, ramp, { small });
      const soul = createSoul(THREE, ramp, { small });
      expect(life.info.meshes).toBe(5);
      expect(soul.info.meshes).toBe(6);
      expect(life.info.instances + soul.info.instances).toBeLessThan(4000);
      life.update(1, 1 / 60, [0, 0, 1]);
      soul.update(1, 1 / 60, [0, 0, 1]);
      life.dispose();
      soul.dispose();
    }
  }, 30_000);
});
