/**
 * The soundscape of the two cities: a quiet, procedural morning
 * mixed by where the lion is. Everything is synthesised with Web Audio:
 * noise beds for breeze, traffic, river and the murmur of the walk; FM and
 * noise chirps for birds; two detuned reeds for a far horn; a filtered
 * saw-and-square reed for the sax by the Flatiron; filtered ticks for paws;
 * and the lion's own voice, leaps and landings, and the letters' bells.
 *
 * All of the deciding (levels, timing, notes, what a roar is made of) is sound-mix.ts.
 * This file only builds nodes from those numbers. Nothing here touches
 * `window` until start(), which must be called from a user gesture: that is
 * when the AudioContext is created.
 */
import {
  LAYERS,
  birdCall,
  cueOf,
  footstep,
  hornCall,
  lap,
  mixAt,
  murmur,
  nextBirdGap,
  nextHornGap,
  nextLapGap,
  nextMurmurGap,
  nextSaxGap,
  saxPhrase,
  seeded,
  swell,
  type BirdCall,
  type Cue,
  type Voice,
  type Footstep,
  type Horn,
  type Lap,
  type Layer,
  type LayerGains,
  type Murmur,
  type SaxPhrase,
  footing,
} from './sound-mix';
import { groundAt } from './world';

export type SoundState = {
  zone: string;
  /** Metres right (+) or left (−) of the loop. */
  offset: number;
  /** Ground covered this frame, 0..1 of walking speed. */
  moving: number;
  /** Paws put down this frame: how many, and which side the last was (0 left, 1 right). */
  paws?: number;
  /** They come down in the bay (true), or on something over it (false); left out, the street plan says. */
  wet?: boolean;
  side?: 0 | 1;
  /** Seconds, the host's clock. */
  time: number;
  /** Metres along the loop. Optional: with it, zones crossfade over their boundaries. */
  s?: number;
};

export type Soundscape = {
  /** Call from a click or key press: creates (or resumes) the AudioContext and fades in. */
  start(): Promise<void>;
  /** Fades out and suspends the context. start() again resumes it. */
  stop(): void;
  /** Every frame: where the lion is and how it walks. Cheap when not playing. */
  update(state: SoundState): void;
  /** Something the lion did, or that it set off, `pan` −1 left to 1 right. Nothing when not playing. */
  play(cue: Cue, k?: number, pan?: number): void;
  /** Stops every source, disconnects every node, closes the context. */
  dispose(): void;
  readonly playing: boolean;
};

/** Master level before the compressor: modest on purpose. */
const MASTER = 3.0; // measured in the browser: 0.5 sat at −45 dBFS RMS (inaudible on laptops); 3.0 ≈ −34 median, peaks ≈ −11
const FADE_IN = 2.5, FADE_OUT = 0.6, LOOKAHEAD = 1.2, TICK_MS = 200, GLIDE = 0.7;

/** Absolute levels of each kind of sound, before its layer's mix and the master. */
const LEVEL = {
  bird: 0.045,
  breezeLow: 0.05,
  breezeAir: 0.03,
  traffic: 0.07,
  hiss: 0.006,
  horn: 0.012,
  riverBed: 0.03,
  lap: 0.07,
  room: 0.01,
  syllable: 0.11,
  sax: 0.032,
  step: 0.06,
  thump: 0.022,
  move: 0.42,
};

type Color = 'white' | 'pink' | 'brown';

/** Six seconds of stereo noise per colour, crossfaded at the loop point so beds never seam. */
function noiseBuffers(ctx: BaseAudioContext): Record<Color, AudioBuffer> {
  const len = Math.floor(ctx.sampleRate * 6), fade = Math.floor(ctx.sampleRate * 0.25);
  const make = (color: Color) => {
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (color === 'white') d[i] = w * 0.5;
        else if (color === 'pink') {
          // Paul Kellet's refined pink filter.
          b0 = 0.99886 * b0 + w * 0.0555179;
          b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.969 * b2 + w * 0.153852;
          b3 = 0.8665 * b3 + w * 0.3104856;
          b4 = 0.55 * b4 + w * 0.5329522;
          b5 = -0.7616 * b5 - w * 0.016898;
          d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
          b6 = w * 0.115926;
        } else {
          last = (last + 0.02 * w) / 1.02;
          d[i] = last * 3.5;
        }
      }
      for (let i = 0; i < fade; i++) {
        const t = i / fade;
        d[i] = d[i] * t + d[len - fade + i] * (1 - t);
      }
    }
    return buf;
  };
  return { white: make('white'), pink: make('pink'), brown: make('brown') };
}

/** A generated outdoor space: a short, dark tail that makes far things sound far rather than quiet. */
function spaceImpulse(ctx: BaseAudioContext, decay: number, damp: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * decay), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const k = Math.max(0.02, 0.6 * Math.exp(-t * damp)); // highs die first
      lp += k * (Math.random() * 2 - 1 - lp);
      d[i] = lp * Math.pow(1 - t, 2.2) * Math.exp(-t * 3) * Math.min(1, i / (ctx.sampleRate * 0.012));
    }
  }
  return ir;
}

/** Everything built on the first start(), torn down by dispose(). */
function build(ctx: AudioContext, seed: number) {
  const owned: AudioNode[] = [];
  const sources = new Set<AudioScheduledSourceNode>();
  const events = new Set<AudioNode[]>();
  const own = <T extends AudioNode>(n: T) => (owned.push(n), n);
  const gainNode = (v: number) => {
    const g = ctx.createGain();
    g.gain.value = v;
    return g;
  };

  const noise = noiseBuffers(ctx);
  const rng = seeded(seed);

  // master → gentle compressor → speakers
  const master = own(gainNode(0));
  const comp = own(ctx.createDynamicsCompressor());
  comp.threshold.value = -20;
  comp.knee.value = 12;
  comp.ratio.value = 3;
  comp.attack.value = 0.01;
  comp.release.value = 0.4;
  master.connect(comp).connect(ctx.destination);
  const conv = own(ctx.createConvolver());
  conv.normalize = true;
  conv.buffer = spaceImpulse(ctx, 2.6, 5);
  const space = own(gainNode(0.9));
  space.connect(conv).connect(master);

  /** A layer's channel: its mix gain, then a dry path to the master and a send into the space. */
  const channel = (dry: number, wet: number) => {
    const input = own(gainNode(0));
    input.connect(own(gainNode(dry))).connect(master);
    input.connect(own(gainNode(wet))).connect(space);
    return input;
  };
  const ch = {
    birds: channel(1, 0.35),
    breeze: channel(1, 0.05),
    traffic: channel(1, 0.12),
    horn: channel(0.45, 0.9),
    river: channel(1, 0.25),
    voices: channel(1, 0.3),
    sax: channel(0.5, 0.9),
    steps: channel(1, 0.04),
    moves: channel(1, 0.3),
  };
  ch.moves.gain.value = 1;
  ch.steps.gain.value = 1; // paws and the lion's own sounds are where it is, not the zone's
  const layerChannels: Record<Layer, GainNode[]> = {
    birds: [ch.birds],
    breeze: [ch.breeze],
    traffic: [ch.traffic, ch.horn],
    river: [ch.river],
    voices: [ch.voices],
    sax: [ch.sax],
  };

  const noiseSource = (color: Color, loop = false) => {
    const s = ctx.createBufferSource();
    s.buffer = noise[color];
    s.loop = loop;
    return s;
  };
  const filter = (type: BiquadFilterType, freq: number, q = 0.7) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  };
  const panner = (pan: number) => {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    return p;
  };

  /** A continuous noise layer, exposed for swells. */
  const bed = (out: AudioNode, color: Color, type: BiquadFilterType, freq: number, gain: number, q = 0.7) => {
    const src = own(noiseSource(color, true));
    const f = own(filter(type, freq, q));
    const g = own(gainNode(gain));
    src.connect(f).connect(g).connect(out);
    src.start(ctx.currentTime, Math.random() * 5);
    sources.add(src);
    return { gain: g, filter: f };
  };

  /** One event's nodes: its sources are played, and everything is disconnected once they have all ended. */
  const event = (nodes: AudioNode[], plays: [AudioScheduledSourceNode, number, number][]) => {
    events.add(nodes);
    let left = plays.length;
    for (const [src, at, end] of plays) {
      sources.add(src);
      src.onended = () => {
        sources.delete(src);
        if (--left > 0) return;
        for (const n of nodes) n.disconnect();
        events.delete(nodes);
      };
      if (src instanceof AudioBufferSourceNode) src.start(at, Math.random() * 4);
      else src.start(at);
      src.stop(end);
    }
  };

  /** Rise to `peak` over `attack`, then fall away so it is all but silent at `at + dur`. */
  const shape = (p: AudioParam, at: number, dur: number, peak: number, attack: number) => {
    p.setValueAtTime(0, at);
    p.linearRampToValueAtTime(peak, at + attack);
    p.setTargetAtTime(0, at + attack, Math.max(0.005, (dur - attack) / 5));
  };
  const contour = (p: AudioParam, at: number, dur: number, values: number[]) => {
    p.setValueAtTime(values[0], at);
    values.slice(1).forEach((v, i) => p.exponentialRampToValueAtTime(Math.max(1, v), at + (dur * (i + 1)) / (values.length - 1)));
  };

  // ── Beds ──────────────────────────────────────────────────────
  const breezeLow = bed(ch.breeze, 'pink', 'lowpass', 420, LEVEL.breezeLow);
  const breezeAir = bed(ch.breeze, 'pink', 'bandpass', 1500, LEVEL.breezeAir * 0.3, 0.5);
  const traffic = bed(ch.traffic, 'brown', 'lowpass', 170, LEVEL.traffic);
  const hiss = bed(ch.traffic, 'pink', 'lowpass', 700, LEVEL.hiss);
  bed(ch.river, 'brown', 'lowpass', 320, LEVEL.riverBed);
  bed(ch.voices, 'pink', 'bandpass', 500, LEVEL.room, 0.9);

  // ── Events ────────────────────────────────────────────────────
  const playBird = (call: BirdCall, at: number) => {
    const pan = panner(call.pan);
    pan.connect(ch.birds);
    const nodes: AudioNode[] = [pan], plays: [AudioScheduledSourceNode, number, number][] = [];
    for (const n of call.notes) {
      const t = at + n.t, env = gainNode(0);
      shape(env.gain, t, n.dur, n.gain * LEVEL.bird, Math.min(0.02, n.dur * 0.25));
      env.connect(pan);
      if (n.noise) {
        const src = noiseSource('white'), bp = filter('bandpass', n.freqs[0], 9);
        contour(bp.frequency, t, n.dur, n.freqs);
        src.connect(bp).connect(env);
        nodes.push(src, bp, env);
        plays.push([src, t, t + n.dur + 0.05]);
      } else {
        const o = ctx.createOscillator();
        contour(o.frequency, t, n.dur, n.freqs);
        o.connect(env);
        nodes.push(o, env);
        plays.push([o, t, t + n.dur + 0.05]);
        if (n.fm) {
          const m = ctx.createOscillator(), depth = gainNode(n.fm[1]);
          m.frequency.value = n.fm[0];
          m.connect(depth).connect(o.frequency);
          nodes.push(m, depth);
          plays.push([m, t, t + n.dur + 0.05]);
        }
      }
    }
    event(nodes, plays);
  };

  const playHorn = (h: Horn, at: number) => {
    const lp = filter('lowpass', 1100, 0.8), env = gainNode(0), pan = panner(h.pan);
    lp.connect(env).connect(pan).connect(ch.horn);
    const end = at + h.beeps[h.beeps.length - 1].t + h.beeps[h.beeps.length - 1].dur;
    env.gain.setValueAtTime(0, at);
    for (const b of h.beeps) {
      env.gain.setTargetAtTime(LEVEL.horn, at + b.t, 0.015);
      env.gain.setTargetAtTime(0, at + b.t + b.dur, 0.04);
    }
    const oscs = h.freqs.map((f, i) => {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = f;
      o.detune.value = i ? 6 : -6;
      o.connect(lp);
      return o;
    });
    event([...oscs, lp, env, pan], oscs.map((o) => [o, at, end + 0.3] as [AudioScheduledSourceNode, number, number]));
  };

  const playLap = (l: Lap, at: number) => {
    const src = noiseSource('pink'), lp = filter('lowpass', l.freq, 0.7), env = gainNode(0), pan = panner(l.pan);
    contour(lp.frequency, at, l.dur, [l.freq, l.to]);
    shape(env.gain, at, l.dur, l.gain * LEVEL.lap, l.dur * 0.4);
    src.connect(lp).connect(env).connect(pan).connect(ch.river);
    event([src, lp, env, pan], [[src, at, at + l.dur + 0.1]]);
  };

  const playMurmur = (m: Murmur, at: number) => {
    const pan = panner(m.pan);
    pan.connect(ch.voices);
    const nodes: AudioNode[] = [pan], plays: [AudioScheduledSourceNode, number, number][] = [];
    for (const s of m.syllables) {
      const t = at + s.t, src = noiseSource('pink'), bp = filter('bandpass', s.freq, s.q), env = gainNode(0);
      shape(env.gain, t, s.dur, s.gain * LEVEL.syllable, Math.min(0.03, s.dur * 0.3));
      src.connect(bp).connect(env).connect(pan);
      nodes.push(src, bp, env);
      plays.push([src, t, t + s.dur + 0.05]);
    }
    event(nodes, plays);
  };

  /**
   * The far sax: one legato reed per phrase. Saw and square through a
   * lowpass that brightens on each note's attack, a body formant, a scoop up
   * into notes and vibrato that blooms on the held ones, plus a breath of
   * noise at each onset.
   */
  const playSax = (p: SaxPhrase, at: number) => {
    const end = at + p.length + 0.6;
    const saw = ctx.createOscillator(), sq = ctx.createOscillator();
    saw.type = 'sawtooth';
    sq.type = 'square';
    sq.detune.value = 4;
    const sqLevel = gainNode(0.35);
    const lp = filter('lowpass', 1400, 1.1), body = filter('peaking', 1200, 1.4), env = gainNode(0), pan = panner(-0.35);
    body.gain.value = 5;
    const vib = ctx.createOscillator(), vibDepth = gainNode(0);
    vib.frequency.value = 5;
    vib.connect(vibDepth);
    vibDepth.connect(saw.frequency);
    vibDepth.connect(sq.frequency);
    saw.connect(lp);
    sq.connect(sqLevel).connect(lp);
    lp.connect(body).connect(env).connect(pan).connect(ch.sax);
    const breath = noiseSource('white', true), breathBp = filter('bandpass', 2600, 1.2), breathEnv = gainNode(0);
    breath.connect(breathBp).connect(breathEnv).connect(pan);

    env.gain.setValueAtTime(0, at);
    for (const n of p.notes) {
      const t = at + n.t, peak = n.vel * LEVEL.sax;
      for (const o of [saw, sq]) {
        o.frequency.setValueAtTime(n.freq * 2 ** (-n.scoop / 1200), t);
        o.frequency.exponentialRampToValueAtTime(n.freq, t + (n.scoop ? 0.07 : 0.01));
      }
      env.gain.setTargetAtTime(peak, t, 0.03);
      env.gain.setTargetAtTime(peak * 0.25, t + n.dur * 0.88, 0.035);
      lp.frequency.setTargetAtTime(1400 + 1300 * n.vel, t, 0.015);
      lp.frequency.setTargetAtTime(1300, t + 0.06, 0.12);
      const depthHz = n.freq * (2 ** (n.vib.depth / 1200) - 1);
      vibDepth.gain.setTargetAtTime(0, t, 0.02);
      if (depthHz > 0) vibDepth.gain.setTargetAtTime(depthHz, t + n.vib.delay, 0.15);
      vib.frequency.setValueAtTime(n.vib.rate, t);
      breathEnv.gain.setTargetAtTime(peak * 0.12, t, 0.01);
      breathEnv.gain.setTargetAtTime(0, t + 0.05, 0.03);
    }
    env.gain.setTargetAtTime(0, at + p.length - 0.15, 0.12);
    event([saw, sq, sqLevel, lp, body, env, pan, vib, vibDepth, breath, breathBp, breathEnv], [
      [saw, at, end],
      [sq, at, end],
      [vib, at, end],
      [breath, at, end],
    ]);
  };

  const playStep = (f: Footstep, at: number) => {
    if (f.gain <= 0) return;
    const pan = panner(f.pan);
    pan.connect(ch.steps);
    const nodes: AudioNode[] = [pan], plays: [AudioScheduledSourceNode, number, number][] = [];
    for (let i = 0; i < f.grains; i++) {
      const t = at + i * 0.013, src = noiseSource('white'), bp = filter('bandpass', f.freq * (1 + i * 0.08), f.q), env = gainNode(0);
      shape(env.gain, t, f.dur, (f.gain * LEVEL.step) / Math.sqrt(f.grains), 0.003);
      src.connect(bp).connect(env).connect(pan);
      nodes.push(src, bp, env);
      plays.push([src, t, t + f.dur + 0.03]);
    }
    if (f.thump > 0) {
      const o = ctx.createOscillator(), env = gainNode(0);
      contour(o.frequency, at, 0.07, [120, 70]);
      shape(env.gain, at, 0.07, f.thump * f.gain * LEVEL.thump, 0.004);
      o.connect(env).connect(pan);
      nodes.push(o, env);
      plays.push([o, at, at + 0.1]);
    }
    event(nodes, plays);
  };

  /** A cue's voices, each a tone or a band of noise through its own envelope. */
  const playVoices = (voices: Voice[], panTo: number) => {
    const at = ctx.currentTime + 0.004, pan = panner(panTo);
    pan.connect(ch.moves);
    const nodes: AudioNode[] = [pan], plays: [AudioScheduledSourceNode, number, number][] = [];
    for (const v of voices) {
      const t = at + v.t, env = gainNode(0);
      shape(env.gain, t, v.dur, v.gain * LEVEL.move, v.attack);
      let out: AudioNode = env;
      if (v.growl) {
        const rough = gainNode(0.6), lfo = ctx.createOscillator(), depth = gainNode(0.4);
        lfo.type = 'triangle';
        lfo.frequency.value = v.growl;
        lfo.connect(depth).connect(rough.gain);
        env.connect(rough);
        out = rough;
        nodes.push(rough, lfo, depth);
        plays.push([lfo, t, t + v.dur + 0.05]);
      }
      out.connect(pan);
      if (v.wave === 'noise') {
        const src = noiseSource('white', true), bp = filter('bandpass', v.freqs[0], v.q ?? 1);
        contour(bp.frequency, t, v.dur, v.freqs);
        src.connect(bp).connect(env);
        nodes.push(src, bp, env);
        plays.push([src, t, t + v.dur + 0.05]);
      } else {
        const o = ctx.createOscillator();
        o.type = v.wave;
        contour(o.frequency, t, v.dur, v.freqs);
        // Take the buzz off a sawtooth: it is a throat, not a synth.
        if (v.wave === 'sawtooth') {
          const lp = filter('lowpass', 1100, 0.9);
          o.connect(lp).connect(env);
          nodes.push(lp);
        } else o.connect(env);
        nodes.push(o, env);
        plays.push([o, t, t + v.dur + 0.05]);
      }
    }
    event(nodes, plays);
  };

  // ── Mix and schedule ──────────────────────────────────────────
  let mix: LayerGains = mixAt({ zone: 'square', offset: 0, s: 0 });
  const now0 = ctx.currentTime;
  const next = { bird: now0 + 1.5, horn: now0 + 9, lap: now0 + 0.5, murmur: now0 + 0.8, sax: now0 + 7 };

  const setMix = (m: LayerGains, time: number) => {
    mix = m;
    const now = ctx.currentTime;
    for (const l of LAYERS) for (const c of layerChannels[l]) c.gain.setTargetAtTime(m[l], now, GLIDE);
    // The breeze breathes; the avenue surges a little.
    const gust = swell(time), air = swell(time, 1.7);
    breezeLow.gain.gain.setTargetAtTime(LEVEL.breezeLow * (0.55 + 0.45 * gust), now, 1.2);
    breezeAir.gain.gain.setTargetAtTime(LEVEL.breezeAir * (0.15 + 0.85 * air * air), now, 1.2);
    breezeAir.filter.frequency.setTargetAtTime(1200 + 900 * air, now, 1.2);
    const surge = swell(time * 0.6, 3);
    traffic.gain.gain.setTargetAtTime(LEVEL.traffic * (0.7 + 0.3 * surge), now, 1.5);
    hiss.gain.gain.setTargetAtTime(LEVEL.hiss * (0.5 + 0.5 * surge), now, 1.5);
  };

  const tick = () => {
    const now = ctx.currentTime, until = now + LOOKAHEAD;
    // After a pause, pick up from now rather than playing everything that was missed.
    for (const k of Object.keys(next) as (keyof typeof next)[]) if (next[k] < now - 0.5) next[k] = now + rng() * 2;
    const at = (t: number) => Math.max(t, now + 0.02);
    while (next.bird < until) {
      if (mix.birds > 0.04) playBird(birdCall(rng), at(next.bird));
      next.bird += nextBirdGap(rng, mix.birds);
    }
    while (next.horn < until) {
      if (mix.traffic > 0.3) playHorn(hornCall(rng), at(next.horn));
      next.horn += nextHornGap(rng);
    }
    while (next.lap < until) {
      if (mix.river > 0.05) playLap(lap(rng), at(next.lap));
      next.lap += nextLapGap(rng);
    }
    while (next.murmur < until) {
      if (mix.voices > 0.08) playMurmur(murmur(rng), at(next.murmur));
      next.murmur += nextMurmurGap(rng) / (0.3 + 0.7 * mix.voices);
    }
    while (next.sax < until) {
      if (mix.sax > 0.15) {
        const p = saxPhrase(rng);
        playSax(p, at(next.sax));
        next.sax += p.length;
      }
      next.sax += nextSaxGap(rng);
    }
  };

  const dispose = () => {
    for (const s of sources) {
      s.onended = null;
      try {
        s.stop();
      } catch {
        /* never started or already stopped */
      }
    }
    sources.clear();
    for (const nodes of events) for (const n of nodes) n.disconnect();
    events.clear();
    for (const n of owned) n.disconnect();
    owned.length = 0;
  };

  return { ctx, master, setMix, tick, playStep, playVoices, dispose };
}

/**
 * `at` is where the lion is now. A host that never calls update() (with reduced
 * motion the page draws one still frame) is still heard from there: without it
 * no layer ever got a level, and the switch said "on" to silence.
 */
export function createSoundscape(at: SoundState): Soundscape {
  let g: ReturnType<typeof build> | null = null;
  let wanted = false, disposed = false, timer = 0, suspendTimer = 0;
  let lastMixAt = -Infinity, last = at;
  const seed = (Math.random() * 2 ** 32) >>> 0;

  const hidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';
  const running = () => !!g && wanted && !hidden() && g.ctx.state === 'running';

  const goLive = () => {
    if (!g || disposed || !wanted || hidden()) return;
    clearTimeout(suspendTimer);
    const { ctx, master } = g;
    void ctx.resume();
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.setTargetAtTime(MASTER, now, FADE_IN / 3);
    apply(last, true);
    g.tick();
    if (!timer) timer = window.setInterval(() => g?.tick(), TICK_MS);
  };

  const goQuiet = () => {
    clearInterval(timer);
    timer = 0;
    if (!g) return;
    const { ctx, master } = g;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.setTargetAtTime(0, now, FADE_OUT / 4);
    clearTimeout(suspendTimer);
    suspendTimer = window.setTimeout(() => {
      if (g && (!wanted || hidden()) && g.ctx.state === 'running') void g.ctx.suspend();
    }, FADE_OUT * 1000 + 100);
  };

  const onVisibility = () => (hidden() ? goQuiet() : goLive());

  function apply(state: SoundState, force = false) {
    if (!g) return;
    const now = g.ctx.currentTime;
    // Paws: every frame, so a landing is never late.
    const n = Math.min(2, state.paws ?? 0);
    if (n > 0 && !force) {
      const ground = state.s !== undefined && Number.isFinite(state.s) ? footing(groundAt(state.s, state.offset), state.wet) : 'paving';
      for (let i = 0; i < n; i++) g.playStep(footstep(ground, state.moving, state.side ?? 0), now + 0.005 + i * 0.03);
    }
    // Levels: ten times a second is plenty for glides of most of a second.
    if (force || now - lastMixAt >= 0.1) {
      lastMixAt = now;
      g.setMix(mixAt(state), state.time);
    }
  }

  return {
    async start() {
      if (disposed) return;
      wanted = true;
      if (!g) {
        // Created synchronously, inside the gesture, so autoplay policy allows it.
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) throw new Error('Web Audio is not available');
        g = build(new Ctor({ latencyHint: 'playback' }), seed);
        document.addEventListener('visibilitychange', onVisibility);
      }
      await g.ctx.resume();
      goLive();
    },
    stop() {
      wanted = false;
      goQuiet();
    },
    update(state) {
      last = state;
      if (running()) apply(state);
    },
    play(cue, k = 0, pan = 0) {
      if (running()) g!.playVoices(cueOf(cue, k), pan);
    },
    dispose() {
      disposed = true;
      wanted = false;
      clearInterval(timer);
      clearTimeout(suspendTimer);
      timer = 0;
      if (!g) return;
      document.removeEventListener('visibilitychange', onVisibility);
      g.dispose();
      void g.ctx.close().catch(() => {});
      g = null;
    },
    get playing() {
      return running();
    },
  };
}
