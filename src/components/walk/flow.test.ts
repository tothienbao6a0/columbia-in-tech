import { describe, expect, it } from 'vitest';
import { FLOW, stepFlow } from './flow';

describe('flow', () => {
  it('builds on chained moves, never past full, and one pounce alone is worth nothing', () => {
    expect(stepFlow(0, [{ kind: 'pounce', chain: 1 }], 15, true, 0)).toBe(0);
    expect(stepFlow(0, [{ kind: 'pounce', chain: 3 }], 15, true, 0)).toBeCloseTo(0.2);
    expect(stepFlow(0.95, [{ kind: 'bounce', run: 1 }, { kind: 'geyser' }], 15, true, 0)).toBe(1);
  });
  it('keeps in the air, drains slowly at a run and fast standing about', () => {
    expect(stepFlow(0.5, [], 15, true, 1)).toBe(0.5);
    expect(stepFlow(0.5, [], 15, false, 1)).toBeCloseTo(0.5 - FLOW.drain);
    expect(stepFlow(0.5, [], 0, false, 1)).toBeCloseTo(0.5 - FLOW.idle);
    expect(stepFlow(0.1, [], 0, false, 9)).toBe(0);
  });
});
