/**
 * The soundscape's arithmetic, pure: where the lion is → how loud each layer
 * is (crossfading over zone boundaries), when the next bird, horn, lap,
 * murmur or sax phrase falls (seeded, so a seed always gives the same
 * morning), and what each one, a paw's landing and the lion's own moves are made of. sound.ts turns
 * these numbers into Web Audio nodes and nothing else.
 */
import { HUB } from './layout';
import { LOOP, ZONES, type Ground, type Zone } from './world';

// ── Randomness ────────────────────────────────────────────────────

export type Rng = () => number;

/** mulberry32: a tiny seeded generator, uniform on [0, 1). */
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const range = (rng: Rng, a: number, b: number) => a + rng() * (b - a);
const pick = <T>(rng: Rng, xs: readonly T[]): T => xs[Math.min(xs.length - 1, Math.floor(rng() * xs.length))];
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (t: number) => t * t * (3 - 2 * t);

// ── Mix by place ──────────────────────────────────────────────────

/** The layers whose loudness follows where the lion is. Footsteps follow its paws instead. */
export const LAYERS = ['birds', 'breeze', 'traffic', 'river', 'voices', 'sax'] as const;
export type Layer = (typeof LAYERS)[number];
export type LayerGains = Record<Layer, number>;

/**
 * Each stretch of the loop, as a mix (0..1 per layer). The square is birds and
 * people; the streets are traffic; the Embarcadero is water and wind. The sax is
 * placed by distance to the Flatiron crossing (`saxNear`), not by zone, so it is 1
 * wherever it may play and that distance does the rest.
 */
export const ZONE_MIX: Record<Zone, LayerGains> = {
  square: { birds: 0.75, breeze: 0.55, traffic: 0.12, river: 0, voices: 1, sax: 1 },
  broadway: { birds: 0.35, breeze: 0.4, traffic: 1, river: 0, voices: 0.3, sax: 0 },
  embarcadero: { birds: 0.9, breeze: 1, traffic: 0.2, river: 1, voices: 0, sax: 0 },
  hillside: { birds: 0.5, breeze: 0.5, traffic: 0.75, river: 0, voices: 0.2, sax: 0 },
  'square-east': { birds: 1, breeze: 0.6, traffic: 0.1, river: 0, voices: 0.45, sax: 0.4 },
};

/** Metres over which one zone's mix hands over to the next. */
export const FADE = 28;

/** Signed shortest distance a − b round the loop, in [−LOOP/2, LOOP/2). */
export function loopDiff(a: number, b: number): number {
  const d = (((a - b) % LOOP) + LOOP) % LOOP;
  return d >= LOOP / 2 ? d - LOOP : d;
}

const zoneLength = (i: number) => {
  const z = ZONES[(i + ZONES.length) % ZONES.length];
  return (((z.to - z.from) % LOOP) + LOOP) % LOOP;
};

/**
 * How much of each zone is heard at s: 1 deep inside a zone, handing over
 * along a smoothstep centred on each boundary. The handover is FADE metres,
 * or narrower where a zone is shorter than that (square-east is ~19 m), so
 * every zone is still heard alone at its middle. Always sums to 1.
 */
export function zoneWeights(s: number, fade = FADE): Record<Zone, number> {
  const out = {} as Record<Zone, number>;
  let sum = 0;
  ZONES.forEach((z, i) => {
    // A boundary's width is shared by the zones on both sides, so their ramps mirror and sum to 1.
    const fadeIn = Math.min(fade, zoneLength(i - 1), zoneLength(i));
    const fadeOut = Math.min(fade, zoneLength(i), zoneLength(i + 1));
    const into = loopDiff(s, z.from), left = loopDiff(z.to, s);
    const w = smooth(clamp01(0.5 + into / fadeIn)) * smooth(clamp01(0.5 + left / fadeOut));
    out[z.name] = w;
    sum += w;
  });
  for (const z of ZONES) out[z.name] = sum > 0 ? out[z.name] / sum : 0;
  return out;
}

/** The sax carries from the Flatiron crossing: full within 15 m, gone past 85 m. */
export function saxNear(s: number, offset: number): number {
  const d = Math.hypot(loopDiff(s, HUB.s), offset - HUB.offset);
  return 1 - smooth(clamp01((d - 15) / 70));
}

/** The river is loudest at the wall (offset > 0 is toward the bay). */
export const riverNear = (offset: number) => 0.35 + 0.65 * clamp01((offset + 6) / 22);
/** Voices belong to the walk itself and thin out across the lawns. */
export const voicesNear = (offset: number) => 1 - 0.7 * clamp01((Math.abs(offset) - 6) / 30);

export type Where = { zone: string; offset: number; s?: number };

const isZone = (z: string): z is Zone => z in ZONE_MIX;

/**
 * Every layer's level for where the lion is. With `s` the zones crossfade
 * over their boundaries; without it the named zone is heard alone.
 */
export function mixAt({ zone, offset, s }: Where): LayerGains {
  const spatial = s !== undefined && Number.isFinite(s);
  const weights: Partial<Record<Zone, number>> = spatial ? zoneWeights(s) : isZone(zone) ? { [zone]: 1 } : { square: 1 };
  const out = Object.fromEntries(LAYERS.map((l) => [l, 0])) as LayerGains;
  for (const [z, w] of Object.entries(weights) as [Zone, number][]) {
    for (const l of LAYERS) out[l] += w * ZONE_MIX[z][l];
  }
  out.river *= riverNear(offset);
  out.voices *= voicesNear(offset);
  out.sax = spatial ? out.sax * saxNear(s, offset) : out.sax * 0.6;
  for (const l of LAYERS) out[l] = clamp01(out[l]);
  return out;
}

/** A slow, uneven swell for wind and traffic, 0..1: three incommensurate sines. */
export function swell(t: number, phase = 0): number {
  const v = 0.55 * Math.sin((2 * Math.PI * t) / 17 + phase) + 0.3 * Math.sin((2 * Math.PI * t) / 7.3 + 1.3 + phase * 2) + 0.15 * Math.sin((2 * Math.PI * t) / 3.1 + 0.4 + phase * 3);
  return clamp01(0.5 + 0.5 * v);
}

// ── Footsteps ─────────────────────────────────────────────────────

export type Footstep = { freq: number; q: number; dur: number; gain: number; grains: number; thump: number; pan: number };

const SURFACE: Record<Ground, Omit<Footstep, 'gain' | 'pan'> & { level: number }> = {
  paving: { freq: 2300, q: 1.3, dur: 0.045, grains: 1, thump: 0.6, level: 1 },
  sidewalk: { freq: 2000, q: 1.2, dur: 0.05, grains: 1, thump: 0.6, level: 0.95 },
  asphalt: { freq: 1500, q: 0.9, dur: 0.05, grains: 1, thump: 0.7, level: 0.85 },
  lawn: { freq: 900, q: 0.6, dur: 0.09, grains: 1, thump: 0.3, level: 0.5 },
  gravel: { freq: 3200, q: 0.6, dur: 0.07, grains: 3, thump: 0.4, level: 0.85 },
  water: { freq: 1250, q: 0.5, dur: 0.15, grains: 3, thump: 0.12, level: 0.95 },
};

/** What a paw really comes down on: the plan's ground, unless he is known to be in the bay (`wet`) or on something over it. */
export const footing = (plan: Ground, wet?: boolean): Ground => (wet ? 'water' : wet === false && plan === 'water' ? 'paving' : plan);

/** One paw: a short filtered tick (and a soft thump) shaped by the ground and the pace (0..1 of a lope, more at a sprint). `side` pans it, 0 left, 1 right. */
export function footstep(ground: Ground, moving: number, side: 0 | 1): Footstep {
  const s = SURFACE[ground];
  const pace = 0.35 + 0.6 * clamp01(moving) + 0.5 * clamp01(moving - 1);
  return { freq: s.freq * (side ? 0.94 : 1), q: s.q, dur: s.dur, grains: s.grains, thump: s.thump * (1 + clamp01(moving - 1)), gain: s.level * pace, pan: side ? 0.08 : -0.08 };
}

// ── Music ─────────────────────────────────────────────────────────

/** Everything tonal sits in D: the sax plays the D blues scale, the whistlers sing its pentatonic. */
export const ROOT = 293.66; // D4
export const PENTATONIC = [0, 3, 5, 7, 10] as const;

/** The nearest pitch of the D minor pentatonic, in any octave. */
export function snapToScale(freq: number, root = ROOT, scale: readonly number[] = PENTATONIC): number {
  const semis = 12 * Math.log2(freq / root);
  const octave = Math.floor(semis / 12);
  let best = 0, bestErr = Infinity;
  for (const deg of [...scale, 12]) {
    const err = Math.abs(semis - (octave * 12 + deg));
    if (err < bestErr) [best, bestErr] = [octave * 12 + deg, err];
  }
  return root * 2 ** (best / 12);
}

// ── Birds ─────────────────────────────────────────────────────────

/** One sung note: a pitch contour over `dur`, optionally buzzed by FM or sung by filtered noise. */
export type Chirp = { t: number; dur: number; freqs: number[]; gain: number; fm?: [rate: number, depth: number]; noise?: boolean };
export type BirdKind = 'robin' | 'chickadee' | 'warbler' | 'finch' | 'sparrow';
export type BirdCall = { kind: BirdKind; pan: number; notes: Chirp[] };

/** A phrase from somewhere in the trees: one of five kinds, each a little different every time. */
export function birdCall(rng: Rng): BirdCall {
  const kind = pick(rng, ['robin', 'chickadee', 'warbler', 'finch', 'sparrow'] as const);
  const pan = range(rng, -0.85, 0.85), k = range(rng, 0.92, 1.1);
  const notes: Chirp[] = [];
  switch (kind) {
    case 'robin': {
      // Carolled two- and three-note figures, each landing on the scale.
      let t = 0;
      for (let i = 0, n = 3 + Math.floor(rng() * 3); i < n; i++) {
        const f = snapToScale(range(rng, 2200, 3200) * k);
        notes.push({ t, dur: range(rng, 0.12, 0.2), freqs: [f * 0.92, f * range(rng, 1.08, 1.22), f], gain: range(rng, 0.8, 1) });
        t += range(rng, 0.2, 0.34);
      }
      break;
    }
    case 'chickadee': {
      // Fee-bee: two clear whistles, the second a scale step down.
      const hi = snapToScale(3900 * k), lo = snapToScale(hi * 0.86);
      notes.push({ t: 0, dur: 0.36, freqs: [hi, hi * 0.99], gain: 0.9 });
      notes.push({ t: range(rng, 0.44, 0.52), dur: 0.4, freqs: [lo, lo * 0.99], gain: 0.8 });
      break;
    }
    case 'warbler': {
      // A quick trill that climbs.
      for (let i = 0, n = 6 + Math.floor(rng() * 5); i < n; i++) {
        const f = (2900 + i * 150) * k;
        notes.push({ t: i * 0.075, dur: 0.055, freqs: [f, f * 1.22], gain: 0.7 });
      }
      break;
    }
    case 'finch': {
      // A tumbling, buzzy chatter: FM gives each note its rasp.
      let t = 0;
      for (let i = 0, n = 4 + Math.floor(rng() * 4); i < n; i++) {
        const f = range(rng, 3100, 4500) * k;
        notes.push({ t, dur: 0.065, freqs: [f, f * 0.72], gain: 0.65, fm: [range(rng, 40, 90), range(rng, 120, 320)] });
        t += range(rng, 0.07, 0.12);
      }
      break;
    }
    case 'sparrow': {
      // Dry chips: high noise through a narrow band, sliding down.
      let t = 0;
      for (let i = 0, n = 2 + Math.floor(rng() * 4); i < n; i++) {
        const f = range(rng, 3800, 5200);
        notes.push({ t, dur: 0.05, freqs: [f * 1.1, f * 0.8], gain: 0.9, noise: true });
        t += range(rng, 0.12, 0.3);
      }
      break;
    }
  }
  return { kind, pan, notes };
}

/** Seconds until the next bird: sparse, and sparser where there are fewer birds. */
export function nextBirdGap(rng: Rng, level: number): number {
  return range(rng, 2.5, 9) / (0.25 + 0.75 * clamp01(level));
}

// ── Traffic: a far horn ───────────────────────────────────────────

export type Horn = { pan: number; freqs: [number, number]; beeps: { t: number; dur: number }[] };

/** A car a few blocks off: two detuned reeds a third apart, one or two short beeps. */
export function hornCall(rng: Rng): Horn {
  const f = range(rng, 380, 470);
  const beeps = [{ t: 0, dur: range(rng, 0.18, 0.45) }];
  if (rng() < 0.4) beeps.push({ t: beeps[0].dur + range(rng, 0.12, 0.2), dur: range(rng, 0.12, 0.25) });
  return { pan: range(rng, -0.8, 0.8), freqs: [f, f * 1.26], beeps };
}

export const nextHornGap = (rng: Rng) => range(rng, 16, 42);

// ── River ─────────────────────────────────────────────────────────

export type Lap = { dur: number; freq: number; to: number; gain: number; pan: number };

/** A wavelet against the wall: a slow, low swell of noise. */
export function lap(rng: Rng): Lap {
  const freq = range(rng, 280, 520);
  return { dur: range(rng, 0.9, 1.8), freq, to: freq * range(rng, 0.55, 0.8), gain: range(rng, 0.6, 1), pan: range(rng, 0.1, 0.7) };
}

export const nextLapGap = (rng: Rng) => range(rng, 1.4, 3.6);

// ── Voices ────────────────────────────────────────────────────────

export type Syllable = { t: number; dur: number; freq: number; q: number; gain: number };
export type Murmur = { pan: number; syllables: Syllable[] };

/** One far-off talker's phrase: a run of soft, voice-band syllables with a falling line. */
export function murmur(rng: Rng): Murmur {
  const base = range(rng, 380, 720), syllables: Syllable[] = [];
  let t = 0;
  for (let i = 0, n = 3 + Math.floor(rng() * 6); i < n; i++) {
    const dur = range(rng, 0.08, 0.24);
    syllables.push({ t, dur, freq: base * range(rng, 0.85, 1.2) * (1 - i * 0.02), q: range(rng, 3.5, 6), gain: range(rng, 0.5, 1) });
    t += dur + range(rng, 0.03, 0.14);
  }
  return { pan: range(rng, -0.7, 0.7), syllables };
}

export const nextMurmurGap = (rng: Rng) => range(rng, 0.5, 2.4);

// ── Sax ───────────────────────────────────────────────────────────

/** Semitones above D4 (null rests) and length in beats, swung. A handful of short, unhurried blues phrases. */
export const MOTIFS: readonly (readonly [number | null, number][])[] = [
  // Down the scale to the root, and hold.
  [[10, 0.67], [7, 0.33], [5, 0.67], [3, 0.33], [0, 2.5]],
  // Up through the blue note, settle on the fifth.
  [[0, 0.67], [3, 0.33], [5, 0.67], [6, 0.33], [7, 1], [null, 0.5], [10, 0.5], [7, 2]],
  // A call from the top, answered low.
  [[12, 1], [10, 0.67], [7, 0.33], [null, 0.5], [3, 0.67], [5, 0.33], [0, 2.5]],
  // Around the minor third, resolving down an octave's corner.
  [[3, 0.67], [5, 0.33], [3, 0.67], [0, 0.33], [-2, 1], [0, 2.5]],
];

export type SaxNote = {
  t: number;
  dur: number;
  freq: number;
  vel: number;
  /** Cents below the note it starts and slides up from. */
  scoop: number;
  /** Vibrato depth (cents) and rate (Hz), arriving `delay` seconds into the note. */
  vib: { depth: number; rate: number; delay: number };
};
export type SaxPhrase = { motif: number; bpm: number; notes: SaxNote[]; length: number };

/** One phrase: a motif at an easy tempo, with scoops into notes and vibrato that blooms on the long ones. */
export function saxPhrase(rng: Rng): SaxPhrase {
  const motif = Math.min(MOTIFS.length - 1, Math.floor(rng() * MOTIFS.length));
  const bpm = range(rng, 72, 88), beat = 60 / bpm;
  const notes: SaxNote[] = [];
  let t = 0;
  const steps = MOTIFS[motif];
  steps.forEach(([semi, beats], i) => {
    const dur = beats * beat;
    if (semi !== null) {
      const last = i === steps.length - 1;
      notes.push({
        t,
        dur,
        freq: ROOT * 2 ** (semi / 12),
        // The phrase leans in, then eases off.
        vel: (last ? 0.8 : 0.9 + 0.1 * Math.sin((i / steps.length) * Math.PI)) * range(rng, 0.9, 1),
        scoop: i === 0 || rng() < 0.3 ? range(rng, 40, 90) : 0,
        vib: { depth: dur > 0.6 ? range(rng, 14, 24) : 0, rate: range(rng, 4.6, 5.6), delay: Math.min(0.35, dur * 0.4) },
      });
    }
    t += dur;
  });
  return { motif, bpm, notes, length: t };
}

/** Seconds between sax phrases: now and then, never a performance. */
export const nextSaxGap = (rng: Rng) => range(rng, 24, 52);

// ── The lion's own sounds ─────────────────────────────────────────

/** One layer of a sound: a tone or a band of noise whose pitch follows `freqs` over `dur`, seconds after the start. */
export type Voice = { t: number; dur: number; attack: number; gain: number; freqs: number[]; wave: 'sine' | 'triangle' | 'sawtooth' | 'noise'; q?: number; /** Roughness: a wobble of the loudness, Hz. */ growl?: number };
export type Cue = 'roar' | 'pounce' | 'land' | 'skid' | 'wall' | 'honk' | 'boing' | 'burst' | 'clatter' | 'slam' | 'wind' | 'answer' | 'splash' | 'purr' | 'clap' | 'whoosh' | 'whack' | 'clang' | 'bang' | 'beep' | 'warn' | 'alarm' | 'siren' | 'engine';

/**
 * What each is made of. `k` shapes it: how hard for a landing, a slam or a
 * knock (0..1), how big a splash (0..1), how strong a roar (0..2), which leap of a chain for a pounce
 * (1..3), which spring in a row for a boing (each one higher).
 */
export function cueOf(cue: Cue, k = 0): Voice[] {
  switch (cue) {
    case 'roar':
      // Chest and throat together, falling away in a rumble: longer and deeper the more breath is behind it.
      return [
        { t: 0, dur: 0.95 + 0.3 * k, attack: 0.05, gain: 0.26 + 0.05 * k, freqs: [88, 138 - 10 * k, 112 - 10 * k, 58 - 6 * k], wave: 'sawtooth', growl: 27 },
        { t: 0, dur: 0.85 + 0.3 * k, attack: 0.05, gain: 0.17 + 0.03 * k, freqs: [131, 208, 165, 84], wave: 'sawtooth', growl: 33 },
        { t: 0, dur: 0.9 + 0.3 * k, attack: 0.06, gain: 0.3 + 0.05 * k, freqs: [380, 820, 560, 240], wave: 'noise', q: 0.9, growl: 27 },
        { t: 0.02, dur: 1.1 + 0.55 * k, attack: 0.08, gain: 0.28 + 0.08 * k, freqs: [62, 52, 40], wave: 'sine' },
      ];
    case 'answer':
      // The same voice from the far side of the world.
      return [
        { t: 0, dur: 1.5, attack: 0.25, gain: 0.05, freqs: [92, 128, 104, 60], wave: 'sawtooth', growl: 22 },
        { t: 0, dur: 1.6, attack: 0.3, gain: 0.05, freqs: [300, 520, 380, 200], wave: 'noise', q: 1.4, growl: 22 },
      ];
    case 'pounce':
      return [
        { t: 0, dur: 0.3 + 0.05 * k, attack: 0.08, gain: 0.1 + 0.03 * k, freqs: [320, 1100 + 300 * k, 500], wave: 'noise', q: 1.1 },
        { t: 0, dur: 0.12, attack: 0.01, gain: 0.09, freqs: [100, 170 + 25 * k], wave: 'sawtooth', growl: 38 },
      ];
    case 'land':
      return [
        { t: 0, dur: 0.16 + 0.12 * k, attack: 0.003, gain: 0.1 + 0.28 * k, freqs: [120, 44], wave: 'sine' },
        { t: 0, dur: 0.12, attack: 0.003, gain: 0.05 + 0.12 * k, freqs: [900, 300], wave: 'noise', q: 0.7 },
      ];
    case 'skid':
      return [{ t: 0, dur: 0.5, attack: 0.05, gain: 0.14, freqs: [1900, 1200, 800], wave: 'noise', q: 0.8, growl: 45 }];
    case 'wall':
      return [0, 0.07, 0.14].map((t): Voice => ({ t, dur: 0.07, attack: 0.003, gain: 0.09, freqs: [1500, 700], wave: 'noise', q: 0.9 }));
    case 'boing': {
      const f = 150 * 1.19 ** Math.min(k, 5);
      return [
        { t: 0, dur: 0.42, attack: 0.004, gain: 0.2, freqs: [f, f * 2.3, f * 1.7, f * 2.1], wave: 'triangle' },
        { t: 0, dur: 0.1, attack: 0.003, gain: 0.12, freqs: [700, 300], wave: 'noise', q: 0.8 },
      ];
    }
    case 'burst':
      return [
        { t: 0, dur: 0.14, attack: 0.002, gain: 0.3, freqs: [190, 60], wave: 'sine' },
        { t: 0, dur: 0.12, attack: 0.002, gain: 0.12, freqs: [2100, 1500], wave: 'triangle' },
        { t: 0.03, dur: 2.1, attack: 0.05, gain: 0.26, freqs: [900, 2600, 2100, 1500], wave: 'noise', q: 0.6 },
      ];
    case 'clatter':
      return [0, 0.05, 0.13, 0.24].map((t, i): Voice => ({ t, dur: 0.09, attack: 0.002, gain: (0.07 + 0.1 * k) * (1 - 0.18 * i), freqs: [[420, 610, 350, 520][i], [260, 380, 210, 300][i]], wave: i % 2 ? 'noise' : 'triangle', q: 2 }));
    case 'slam':
      return [
        { t: 0, dur: 0.7 + 0.5 * k, attack: 0.003, gain: 0.3 + 0.14 * k, freqs: [92, 40, 28], wave: 'sine' },
        { t: 0, dur: 0.35, attack: 0.002, gain: 0.16 + 0.14 * k, freqs: [700, 180], wave: 'noise', q: 0.5 },
        { t: 0.08, dur: 0.6, attack: 0.05, gain: 0.07 * (1 + k), freqs: [1800, 700], wave: 'noise', q: 0.6, growl: 19 },
      ];
    case 'splash':
      // The plunge, the sheet of water going up, and it all coming down again.
      return [
        { t: 0, dur: 0.18 + 0.1 * k, attack: 0.004, gain: 0.08 + 0.2 * k, freqs: [210, 70], wave: 'sine' },
        { t: 0, dur: 0.3 + 0.35 * k, attack: 0.012, gain: 0.1 + 0.2 * k, freqs: [700, 2400, 1300], wave: 'noise', q: 0.5 },
        { t: 0.16 + 0.2 * k, dur: 0.4 + 0.6 * k, attack: 0.08, gain: 0.05 + 0.1 * k, freqs: [3200, 2300, 1500], wave: 'noise', q: 0.7, growl: 23 },
      ];
    case 'wind':
      return [{ t: 0, dur: 1.5, attack: 0.55, gain: 0.05 + 0.08 * k, freqs: [420, 900 + 500 * k, 520], wave: 'noise', q: 1.3 }];
    case 'purr':
      return [
        { t: 0, dur: 1.9, attack: 0.25, gain: 0.16, freqs: [58, 64, 56, 62], wave: 'sawtooth', growl: 24 },
        { t: 0, dur: 1.9, attack: 0.3, gain: 0.07, freqs: [240, 300, 230], wave: 'noise', q: 1.2, growl: 24 },
      ];
    case 'clap':
      return [
        { t: 0, dur: 0.1, attack: 0.002, gain: 0.26, freqs: [1500, 700], wave: 'noise', q: 0.8 },
        { t: 0, dur: 0.12, attack: 0.002, gain: 0.16, freqs: [240, 110], wave: 'sine' },
      ];
    case 'whoosh':
      return [{ t: 0, dur: 0.17 + 0.05 * k, attack: 0.05, gain: 0.13, freqs: [500, 1700 + 250 * k, 620], wave: 'noise', q: 1.6 }];
    case 'whack':
      // A paw on a tin: a thump under it, a crack on top, and the panel ringing.
      return [
        { t: 0, dur: 0.16 + 0.12 * k, attack: 0.002, gain: 0.24 + 0.16 * k, freqs: [170 - 40 * k, 48], wave: 'sine' },
        { t: 0, dur: 0.07, attack: 0.002, gain: 0.2 + 0.12 * k, freqs: [2600, 900], wave: 'noise', q: 0.6 },
        { t: 0.01, dur: 0.2, attack: 0.002, gain: 0.08, freqs: [540 + 160 * k, 430], wave: 'triangle' },
      ];
    case 'clang':
      return [1, 1.47, 2.09].map((f, i): Voice => ({ t: 0, dur: 0.6 - 0.12 * i, attack: 0.002, gain: 0.13 - 0.03 * i, freqs: [f * 480, f * 472], wave: 'triangle' }));
    case 'bang':
      return [
        { t: 0, dur: 0.5 + 0.3 * k, attack: 0.002, gain: 0.32, freqs: [120, 34], wave: 'sine' },
        { t: 0, dur: 0.4 + 0.3 * k, attack: 0.002, gain: 0.26, freqs: [2200, 500, 200], wave: 'noise', q: 0.5 },
        ...[0.09, 0.17, 0.3].map((t, i): Voice => ({ t, dur: 0.09, attack: 0.002, gain: 0.07, freqs: [[900, 640, 760][i], [600, 420, 500][i]], wave: 'triangle' })),
      ];
    case 'beep':
      return [0, 0.09].map((t, i): Voice => ({ t, dur: 0.07, attack: 0.004, gain: 0.07, freqs: [[880, 1320][i] * (1 + 0.1 * k), [900, 1400][i] * (1 + 0.1 * k)], wave: 'triangle' }));
    case 'warn':
      // Winding up: the sound to dodge on.
      return [
        { t: 0, dur: 0.55, attack: 0.03, gain: 0.1, freqs: [320, 520, 1150], wave: 'sawtooth' },
        { t: 0, dur: 0.55, attack: 0.03, gain: 0.05, freqs: [640, 1040, 2300], wave: 'triangle' },
      ];
    case 'alarm':
      return [0, 0.3, 0.6, 0.9].flatMap((t): Voice[] => [{ t, dur: 0.14, attack: 0.005, gain: 0.05, freqs: [980, 990], wave: 'triangle' }, { t: t + 0.15, dur: 0.14, attack: 0.005, gain: 0.05, freqs: [740, 745], wave: 'triangle' }]);
    case 'siren':
      return [{ t: 0, dur: 1.9, attack: 0.3, gain: 0.035 + 0.02 * k, freqs: [520, 900, 540, 900, 520], wave: 'triangle' }];
    case 'engine':
      return [{ t: 0, dur: 0.8, attack: 0.1, gain: 0.12, freqs: [48, 96, 60], wave: 'sawtooth', growl: 18 }];
    case 'honk':
      return [370 + 40 * (k % 3), 466 + 50 * (k % 3)].flatMap((f) => [0, 0.2].map((t): Voice => ({ t, dur: t ? 0.28 : 0.13, attack: 0.012, gain: 0.05, freqs: [f, f * 0.99], wave: 'sawtooth' })));
  }
}
