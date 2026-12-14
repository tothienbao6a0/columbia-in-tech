import { describe, expect, it } from 'vitest';
import { CAP, rectOutline } from './fabric';
import { surfaceAt } from './ground';
import { MARGIN, marginBlocked, marginInfo, marginKind, planBoxes, planMargin, touchesPlan } from './margin';
import { K, R, onLoop, toStreet, zoneAt } from './world';

const plan = planMargin({ small: false });

describe('the margin behind the street plan', () => {
  it('keeps every lot clear of the plan’s own buildings', () => {
    const boxes = planBoxes();
    expect(boxes.length).toBeGreaterThan(50);
    for (const l of plan.lots) expect(touchesPlan(boxes, l.frame, l.side, l.w, l.d)).toBe(false);
  });

  it('fills the belt between the plan and the city, and stops short of the city', () => {
    for (const l of plan.lots) {
      for (const p of rectOutline(l.frame, l.side, l.w, l.d)) {
        expect(p.a).toBeGreaterThanOrEqual(MARGIN.strips[0][0] - 1e-6);
        expect(p.a).toBeLessThanOrEqual(CAP.from);
      }
    }
    // Round the whole planet, both sides: no 100 m stretch of the city-facing strip left empty but the river's.
    for (const side of [1, -1] as const) {
      for (let s = 0; s < 2 * Math.PI * R; s += 100) {
        if (marginKind(s, side) === 'river' || marginKind(s + 100, side) === 'river') continue;
        const near = plan.solids.filter((q) => q.side === side && ((q.s - s + 4 * Math.PI * R) % (2 * Math.PI * R)) < 100);
        expect(near.length, `side ${side} s ${s.toFixed(0)}`).toBeGreaterThan(0);
      }
    }
  });

  it('builds what the loop backs onto: halls on campus, rows on the streets, woods in the parks, nothing on the Hudson', () => {
    const at = (l: { s: number; offset: number }) => marginKind(l.s, l.offset > 0 ? 1 : -1);
    expect(plan.lots.filter((l) => l.hall).every((l) => at(l) === 'campus')).toBe(true);
    expect(plan.lots.filter((l) => !l.hall).every((l) => at(l) === 'city')).toBe(true);
    expect(plan.lots.some((l) => l.hall)).toBe(true);
    expect(plan.lots.some((l) => !l.hall)).toBe(true);
    expect(plan.trees).toBeGreaterThan(30);
    for (const q of plan.solids) expect(zoneAt(q.s) === 'riverside' && q.side > 0).toBe(false);
    expect(marginKind(250 * K, 1)).toBe('river');
    expect(marginKind(250 * K, -1)).toBe('park');
    expect(marginKind(350 * K, 1)).toBe('park'); // Morningside Park
  });

  it('stands the campus halls and the park woods on lawn, not on a moat of paving', () => {
    for (const l of plan.lots.filter((x) => x.hall)) expect(surfaceAt(l.s, l.offset)).toBe('lawn');
    const woods = plan.solids.filter((q) => q.hx < 1 && zoneAt(q.s) === 'morningside');
    expect(woods.length).toBeGreaterThan(10);
    for (const t of woods) {
      const st = toStreet(t.frame.origin);
      expect(surfaceAt(st.s, st.offset)).toBe('lawn');
    }
  });

  it('adds no draws and stays in budget', () => {
    const full = marginInfo({ small: false }), small = marginInfo({ small: true });
    for (const s of full.shapes) expect(['box', 'cone', 'cylinder', 'pyramid', 'sphere']).toContain(s);
    expect(full.instances).toBeLessThan(1600);
    expect(small.instances).toBeLessThan(full.instances);
    expect(small.lots).toBe(full.lots); // the same buildings, small or not: collision is shared
  });

  it('is solid where it stands and open on the loop and in its cross streets', () => {
    const l = plan.lots[Math.floor(plan.lots.length / 2)]!;
    expect(marginBlocked(onLoop(l.s, l.offset).dir)).toBe(true);
    expect(marginBlocked(onLoop(l.s, 0).dir)).toBe(false);
    expect(marginBlocked(onLoop(l.s, Math.sign(l.offset) * 30).dir)).toBe(false);
    const gap = l.slot.sA - (MARGIN.cross / 2) / Math.cos(MARGIN.strips[l.strip][1] / R);
    if (l.corner === -1) expect(marginBlocked(onLoop(gap, l.offset).dir)).toBe(false);
  });

  it('is deterministic', () => {
    expect(planMargin({ small: false }).lots.map((l) => [l.s, l.offset, l.w, l.d, l.storeys])).toEqual(plan.lots.map((l) => [l.s, l.offset, l.w, l.d, l.storeys]));
  });
});
