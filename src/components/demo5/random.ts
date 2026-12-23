/** A seeded random stream (mulberry32): the same crowd every time. */
export type Random = () => number;
export function random(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How a street's people lie across its depth: even, thinning out towards the far side (it has no kerb), or growing from nobody to many. */
export type Lie = 'even' | 'thin' | 'grow';
export function depth(lie: Lie, rnd: Random): number {
  if (lie === 'even') return rnd();
  for (;;) {
    const u = rnd();
    if (lie === 'thin' ? rnd() > (u - 0.62) / 0.4 : rnd() < Math.min(u ** 1.7, (1 - u) / 0.09)) return u;
  }
}
