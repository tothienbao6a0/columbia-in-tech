import { describe, expect, it } from 'vitest';
import { CAP } from './fabric';
import { surfaceAt } from './ground';
import { TOUR, outline, overlapping, standing, type Rect } from './layout';
import { marginBlocked, marginInfo, marginKind, planMargin, touchesPlan } from './margin';
import { K, R, SIDE, SIDE_STREETS, groundAt, latitudeAt, onLoop, onSideStreet, toStreet, zoneAt } from './world';

const plan = planMargin({ small: false });

describe('the margin behind the street plan', () => {
  const rect = (l: { frame: Rect['frame']; w: number; d: number }): Rect => ({ frame: l.frame, hx: l.w / 2, hz: l.d / 2 });

  it('keeps every lot clear of the plan’s own buildings and of its neighbours', () => {
    const boxes = standing();
    expect(boxes.length).toBeGreaterThan(80);
    for (const l of plan.lots) expect(touchesPlan(boxes, l.frame, l.w, l.d, 0.25)).toBe(false);
    for (const [i, a] of plan.lots.entries()) for (const b of plan.lots.slice(i + 1)) expect(overlapping(rect(a), rect(b))).toBe(false);
  });

  it('stands every lot off the roads and their sidewalks', () => {
    for (const l of plan.lots)
      for (const p of outline(rect(l))) {
        expect(onSideStreet(p.s, p.offset)).toBeNull();
        expect(Math.abs(p.offset)).toBeLessThan(CAP.from);
        expect(['asphalt', 'water', 'paving']).not.toContain(groundAt(p.s, p.offset));
      }
    for (const l of TOUR) expect(marginBlocked(onLoop(l.s, l.offset).dir)).toBe(false);
  });

  it('closes the blocks: the avenue and the side streets are lined almost end to end', () => {
    const all = [...standing(), ...plan.lots.map(rect)];
    /** Does something stand within `deep` metres behind (s, offset), stepping by (ds, dof)? */
    const built = (s: number, o: number) => all.some((q) => {
      const p = onLoop(s, o).dir.map((v, i) => v * R - q.frame.origin[i]!);
      const on = (a: readonly number[]) => p[0]! * a[0]! + p[1]! * a[1]! + p[2]! * a[2]!;
      return Math.abs(on(q.frame.y)) < 12 && Math.abs(on(q.frame.x)) < q.hx && Math.abs(on(q.frame.z)) < q.hz;
    });
    let hit = 0, n = 0;
    for (const side of [1, -1] as const)
      for (let s = 0; s < 2 * Math.PI * R; s += 1.5) {
        if (marginKind(s, side) !== 'city' || onSideStreet(s, side * 75) || groundAt(s, side * 75) === 'water') continue;
        n++;
        if (built(s, side * 74)) hit++;
      }
    expect(hit / n, 'the avenue').toBeGreaterThan(0.9);
    hit = n = 0;
    for (const x of SIDE_STREETS)
      for (const way of [1, -1])
        for (let o = x.from + 8; o < 78; o += 1) {
          const s = x.s + (way * (SIDE.half + 4)) / Math.cos(latitudeAt(x.s, x.side * o) / R);
          if (marginKind(s, x.side) !== 'city' || groundAt(s, x.side * o) === 'water') continue;
          n++;
          if (built(s, x.side * o)) hit++;
        }
    expect(hit / n, 'the side streets').toBeGreaterThan(0.8);
  });

  it('builds what the loop backs onto: rows on the streets, woods in the park, nothing on the bay', () => {
    expect(plan.lots.every((l) => marginKind(l.s, l.offset > 0 ? 1 : -1) === 'city')).toBe(true);
    expect(plan.trees).toBeGreaterThan(30);
    for (const q of plan.solids) expect(zoneAt(q.s) === 'embarcadero' && q.side > 0).toBe(false);
    expect(marginKind(250 * K, 1)).toBe('bay');
    expect(marginKind(250 * K, -1)).toBe('city'); // downtown San Francisco
    expect(marginKind(350 * K, -1)).toBe('park'); // the hilltop park
    expect(marginKind(350 * K, 1)).toBe('city');
  });

  it('stands the park woods on lawn and the garden trees in the yards, not on a moat of paving', () => {
    const trees = plan.solids.filter((q) => q.hx < 1).map((t) => toStreet(t.frame.origin));
    expect(trees.length).toBe(plan.trees + plan.gardens);
    const on = trees.map((p) => surfaceAt(p.s, p.offset));
    expect(on.filter((x) => x === 'lawn').length).toBe(plan.trees);
    expect(on.filter((x) => x === 'yard').length).toBe(plan.gardens);
  });

  it('turns a facade to every side street a lot’s end stands on', () => {
    let ends = 0;
    for (const l of plan.lots) {
      const street = ([-1, 1] as const).filter((way) => {
        const p = toStreet([0, 1, 2].map((i) => l.frame.origin[i]! + l.frame.x[i]! * way * (l.w / 2 + 2)) as [number, number, number]);
        return onSideStreet(p.s, p.offset);
      });
      if (!street.length) continue;
      ends++;
      expect(l.corner).toBe(street[0]);
    }
    expect(ends).toBeGreaterThan(18);
  });

  it('adds no draws and stays in budget', () => {
    const full = marginInfo({ small: false }), small = marginInfo({ small: true });
    for (const s of full.shapes) expect(['box', 'cone', 'cylinder', 'pyramid', 'sphere', 'wedge']).toContain(s);
    expect(full.instances).toBeLessThan(8600); // ~2,600 of them dress the ends and backs in sight (masses.test.ts)
    expect(small.instances).toBeLessThan(full.instances);
    expect(small.lots).toBe(full.lots); // the same buildings, small or not: collision is shared
  });

  it('is solid where it stands and open on the loop and in its cross streets', () => {
    const l = plan.lots[Math.floor(plan.lots.length / 2)]!;
    expect(marginBlocked(onLoop(l.s, l.offset).dir)).toBe(true);
    for (let s = 0; s < 800; s += 5) expect(marginBlocked(onLoop(s, 0).dir)).toBe(false);
for (const x of SIDE_STREETS) for (let o = x.from; o < CAP.from; o += 2) for (const m of [0, 5, -5]) expect(marginBlocked(onLoop(x.s + m, x.side * o).dir)).toBe(false);
  });

  it('is deterministic', () => {
    expect(planMargin({ small: false }).lots.map((l) => [l.s, l.offset, l.w, l.d, l.storeys])).toEqual(plan.lots.map((l) => [l.s, l.offset, l.w, l.d, l.storeys]));
  });
});
