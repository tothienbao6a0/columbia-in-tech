import { describe, expect, it } from 'vitest';
import { HUB } from './layout';
import {
  FADE,
  LAYERS,
  MOTIFS,
  PENTATONIC,
  ROOT,
  ZONE_MIX,
  birdCall,
  cueOf,
  footing,
  footstep,
  type Cue,
  hornCall,
  lap,
  loopDiff,
  mixAt,
  murmur,
  nextBirdGap,
  nextHornGap,
  nextSaxGap,
  saxNear,
  saxPhrase,
  seeded,
  snapToScale,
  swell,
  zoneWeights,
} from './sound-mix';
import { K, LOOP, ZONES, zoneAt, wrap } from './world';

const mid = (z: (typeof ZONES)[number]) => wrap((z.from + z.to) / 2);

describe('seeded randomness', () => {
  it('repeats for a seed and differs across seeds, staying in [0, 1)', () => {
    const a = seeded(7), b = seeded(7), c = seeded(8);
    const xs = Array.from({ length: 200 }, a);
    expect(Array.from({ length: 200 }, b)).toEqual(xs);
    expect(Array.from({ length: 200 }, c)).not.toEqual(xs);
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
  });

  it('gives the same morning for the same seed', () => {
    expect(birdCall(seeded(3))).toEqual(birdCall(seeded(3)));
    expect(saxPhrase(seeded(3))).toEqual(saxPhrase(seeded(3)));
  });
});

describe('mix by place', () => {
  it('hears one zone alone deep inside it, matching zoneAt', () => {
    for (const z of ZONES) {
      const w = zoneWeights(mid(z));
      expect(zoneAt(mid(z))).toBe(z.name);
      expect(w[z.name]).toBeCloseTo(1, 6);
    }
  });

  it('weights always sum to 1, all round the loop', () => {
    for (let s = 0; s < LOOP; s += 3.7) {
      const sum = Object.values(zoneWeights(s)).reduce((a, b) => a + b, 0);
      expect(sum).toBeCloseTo(1, 9);
    }
  });

  it('crossfades evenly across every boundary, including the one that wraps', () => {
    for (let i = 0; i < ZONES.length; i++) {
      const a = ZONES[i], b = ZONES[(i + 1) % ZONES.length];
      const edge = wrap(a.to);
      const w = zoneWeights(edge);
      expect(w[a.name]).toBeCloseTo(0.5, 6);
      expect(w[b.name]).toBeCloseTo(0.5, 6);
      // A quarter of the fade in, the new zone leads; past the fade the old one is gone.
      expect(zoneWeights(edge + FADE / 4)[b.name]).toBeGreaterThan(0.5);
      expect(zoneWeights(edge + FADE / 2 + 0.01)[a.name]).toBe(0);
    }
  });

  it('changes smoothly with s: no step bigger than a small slope', () => {
    let prev = mixAt({ zone: '', offset: 0, s: 0 });
    for (let s = 0.5; s < LOOP; s += 0.5) {
      const next = mixAt({ zone: '', offset: 0, s });
      for (const l of LAYERS) expect(Math.abs(next[l] - prev[l])).toBeLessThan(0.06);
      prev = next;
    }
  });

  it('puts traffic on the streets and the water on the Embarcadero', () => {
    const at = (name: string) => mixAt({ zone: name, offset: 0, s: mid(ZONES.find((z) => z.name === name)!) });
    expect(at('broadway').traffic).toBeGreaterThan(at('square').traffic * 4);
    expect(at('hillside').traffic).toBeGreaterThan(0.5);
    expect(at('embarcadero').river).toBeGreaterThan(0.3);
    expect(at('broadway').river).toBe(0);
    expect(at('square').voices).toBeGreaterThan(at('embarcadero').voices);
  });

  it('falls back to the named zone without s, and to the square for an unknown one', () => {
    expect(mixAt({ zone: 'broadway', offset: 0 }).traffic).toBe(ZONE_MIX.broadway.traffic);
    expect(mixAt({ zone: 'nowhere', offset: 0 }).voices).toBe(ZONE_MIX.square.voices);
  });

  it('louder river at the wall, quieter voices out on the lawns', () => {
    const s = mid(ZONES[2]);
    expect(mixAt({ zone: 'embarcadero', offset: 14, s }).river).toBeGreaterThan(mixAt({ zone: 'embarcadero', offset: -10, s }).river);
    const c = mid(ZONES[0]);
    expect(mixAt({ zone: 'square', offset: 30, s: c }).voices).toBeLessThan(mixAt({ zone: 'square', offset: 0, s: c }).voices);
  });

  it('plays the sax only near the Flatiron crossing', () => {
    expect(saxNear(HUB.s, HUB.offset)).toBe(1);
    expect(saxNear(HUB.s + 40, HUB.offset)).toBeGreaterThan(0);
    expect(saxNear(HUB.s + 40, HUB.offset)).toBeLessThan(1);
    expect(saxNear(HUB.s + 100, 0)).toBe(0);
    expect(mixAt({ zone: 'embarcadero', offset: 0, s: mid(ZONES[2]) }).sax).toBe(0);
    // The crossing is at s = 0, so a lion just behind the wrap point still hears it.
    expect(saxNear(LOOP - 5, HUB.offset)).toBe(1);
  });

  it('keeps every level in 0..1', () => {
    for (let s = 0; s < LOOP; s += 11) {
      for (const offset of [-40, -6, 0, 6, 20, 60]) {
        const m = mixAt({ zone: zoneAt(s), offset, s });
        for (const l of LAYERS) expect(m[l]).toBeGreaterThanOrEqual(0), expect(m[l]).toBeLessThanOrEqual(1);
      }
    }
  });

  it('measures loop distance the short way round', () => {
    expect(loopDiff(5, LOOP - 5)).toBeCloseTo(10);
    expect(loopDiff(LOOP - 5, 5)).toBeCloseTo(-10);
    expect(loopDiff(-70 * K, LOOP - 70 * K)).toBeCloseTo(0);
  });

  it('swells slowly within 0..1', () => {
    for (let t = 0; t < 60; t += 0.25) {
      const v = swell(t);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      expect(Math.abs(swell(t + 0.1) - v)).toBeLessThan(0.15);
    }
  });
});

describe('footsteps', () => {
  it('are shaped by the ground and the pace, and heavier at a sprint', () => {
    expect(footstep('lawn', 1, 0).gain).toBeLessThan(footstep('paving', 1, 0).gain);
    expect(footstep('paving', 0.3, 0).gain).toBeLessThan(footstep('paving', 1, 0).gain);
    expect(footstep('paving', 2, 0).gain).toBeGreaterThan(footstep('paving', 1, 0).gain);
    expect(footstep('gravel', 1, 0).grains).toBeGreaterThan(1);
    expect(footstep('paving', 1, 0).pan).toBe(-footstep('paving', 1, 1).pan);
  });
});

describe("the lion's own sounds", () => {
  const cues: Cue[] = ['roar', 'pounce', 'land', 'skid', 'wall', 'honk', 'boing', 'burst', 'clatter', 'slam', 'wind', 'answer', 'splash', 'purr', 'clap', 'whoosh', 'whack', 'clang', 'bang', 'beep', 'warn', 'alarm', 'siren', 'engine'];
  it('are all short, audible and playable: pitches above zero, attacks inside their length', () => {
    for (const c of cues)
      for (const k of ['land', 'slam', 'clatter', 'wind', 'splash', 'whack', 'bang', 'beep', 'siren', 'whoosh'].includes(c) ? [0, 0.5, 1] : c === 'roar' ? [0.25, 1, 2] : [0, 1, 3, 12])
        for (const v of cueOf(c, k)) {
          expect(v.freqs.length).toBeGreaterThan(1);
          expect(Math.min(...v.freqs)).toBeGreaterThan(20);
          expect(v.gain).toBeGreaterThan(0);
          expect(v.gain).toBeLessThan(0.5);
          expect(v.attack).toBeLessThan(v.dur);
          expect(v.t + v.dur).toBeLessThan(2.5);
        }
  });
  it('spring higher each time in a row', () => {
    for (let k = 1; k < 5; k++) expect(cueOf('boing', k)[0].freqs[1]).toBeGreaterThan(cueOf('boing', k - 1)[0].freqs[1]);
  });
  it('land harder from higher', () => {
    expect(cueOf('splash', 1)[1].gain).toBeGreaterThan(cueOf('splash', 0)[1].gain * 2);
    // In the bay he splashes, on a bridge over it he does not, and the plan speaks for the lion on its rounds.
    expect([footing('gravel', true), footing('water', false), footing('water'), footing('lawn', false)]).toEqual(['water', 'paving', 'water', 'lawn']);
    expect(cueOf('land', 1)[0].gain).toBeGreaterThan(cueOf('land', 0)[0].gain * 2);
  });
});

describe('events', () => {
  it('birds: sparse, varied, all five kinds turn up, and whistles land on the scale', () => {
    const rng = seeded(11), kinds = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const c = birdCall(rng);
      kinds.add(c.kind);
      expect(c.notes.length).toBeGreaterThan(0);
      expect(Math.abs(c.pan)).toBeLessThanOrEqual(0.85);
      for (const n of c.notes) expect(n.freqs.every((f) => f > 1500 && f < 7000)).toBe(true);
      if (c.kind === 'chickadee') {
        for (const n of c.notes) expect(snapToScale(n.freqs[0])).toBeCloseTo(n.freqs[0], 6);
      }
    }
    expect(kinds.size).toBe(5);
    const g = seeded(2);
    for (let i = 0; i < 100; i++) expect(nextBirdGap(g, 1)).toBeGreaterThanOrEqual(2.5);
    // Fewer birds where the mix has fewer.
    const avg = (level: number) => {
      const r = seeded(5);
      return Array.from({ length: 300 }, () => nextBirdGap(r, level)).reduce((a, b) => a + b) / 300;
    };
    expect(avg(0.2)).toBeGreaterThan(avg(1) * 2);
  });

  it('snaps any pitch to the D minor pentatonic', () => {
    const allowed = new Set(PENTATONIC.map((d) => d % 12));
    for (let f = 200; f < 6000; f *= 1.037) {
      const semis = Math.round(12 * Math.log2(snapToScale(f) / ROOT));
      expect(allowed.has(((semis % 12) + 12) % 12)).toBe(true);
      expect(Math.abs(12 * Math.log2(snapToScale(f) / f))).toBeLessThanOrEqual(1.5);
    }
  });

  it('horns: rare, short, a third apart', () => {
    const rng = seeded(4);
    for (let i = 0; i < 50; i++) {
      const h = hornCall(rng);
      expect(h.freqs[1] / h.freqs[0]).toBeCloseTo(1.26);
      expect(h.beeps.length).toBeLessThanOrEqual(2);
      expect(h.beeps.every((b) => b.dur <= 0.45)).toBe(true);
      if (h.beeps[1]) expect(h.beeps[1].t).toBeGreaterThan(h.beeps[0].t + h.beeps[0].dur);
      expect(nextHornGap(rng)).toBeGreaterThanOrEqual(16);
    }
  });

  it('laps and murmurs stay low and soft', () => {
    const rng = seeded(9);
    for (let i = 0; i < 50; i++) {
      const l = lap(rng);
      expect(l.freq).toBeLessThan(600);
      expect(l.to).toBeLessThan(l.freq);
      const m = murmur(rng);
      expect(m.syllables.length).toBeGreaterThanOrEqual(3);
      for (let j = 1; j < m.syllables.length; j++) {
        const a = m.syllables[j - 1];
        expect(m.syllables[j].t).toBeGreaterThan(a.t + a.dur);
      }
      for (const s of m.syllables) expect(s.freq).toBeGreaterThan(250), expect(s.freq).toBeLessThan(1000);
    }
  });
});

describe('sax', () => {
  it('plays each motif’s notes in order, back to back, ending on a long note', () => {
    const rng = seeded(21), seen = new Set<number>();
    for (let i = 0; i < 60; i++) {
      const p = saxPhrase(rng);
      seen.add(p.motif);
      const beat = 60 / p.bpm;
      expect(p.bpm).toBeGreaterThanOrEqual(72);
      expect(p.bpm).toBeLessThanOrEqual(88);
      expect(p.notes.length).toBe(MOTIFS[p.motif].filter(([s]) => s !== null).length);
      expect(p.length).toBeCloseTo(MOTIFS[p.motif].reduce((a, [, b]) => a + b, 0) * beat, 9);
      for (let j = 1; j < p.notes.length; j++) {
        const a = p.notes[j - 1];
        expect(p.notes[j].t).toBeGreaterThanOrEqual(a.t + a.dur - 1e-9);
      }
      const last = p.notes[p.notes.length - 1];
      expect(last.dur).toBeGreaterThanOrEqual(2 * beat);
      expect(last.t + last.dur).toBeCloseTo(p.length, 9);
      expect(last.vib.depth).toBeGreaterThan(0); // the held note blooms
      expect(p.notes[0].scoop).toBeGreaterThan(0); // and the phrase slides in
      expect(p.length).toBeLessThan(8);
    }
    expect(seen.size).toBe(MOTIFS.length);
  });

  it('stays in the D blues scale, in a tenor-ish register, at a gentle level', () => {
    const blues = new Set([0, 3, 5, 6, 7, 10]);
    const rng = seeded(8);
    for (let i = 0; i < 40; i++) {
      for (const n of saxPhrase(rng).notes) {
        const semis = Math.round(12 * Math.log2(n.freq / ROOT));
        expect(blues.has(((semis % 12) + 12) % 12)).toBe(true);
        expect(n.freq).toBeGreaterThan(200);
        expect(n.freq).toBeLessThan(700);
        expect(n.vel).toBeGreaterThan(0);
        expect(n.vel).toBeLessThanOrEqual(1);
        if (n.dur < 0.5) expect(n.vib.depth).toBe(0);
      }
      expect(nextSaxGap(rng)).toBeGreaterThanOrEqual(24);
    }
  });
});
