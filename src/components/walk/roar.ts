/*
 * What a roar does to the street, pure: a wave that runs out from the lion.
 * People jump and lean away from it, birds burst up, leaves whirl, cars rock
 * on their springs and honk back. Nobody is hurt: they are startled, then
 * they get on with their morning.
 */
export const SHOCK = {
  /** How fast it runs out and how far it carries, metres. */
  speed: 42,
  reach: 24,
  /** A full-throated one carries this much further, and one from a rooftop as much again. */
  more: 34,
  /** How high someone right beside it hops, metres, and how long that takes. */
  hop: 0.26,
  hopFor: 0.34,
  /** Seconds they stay braced. */
  brace: 1.5,
} as const;

/** A roar going on (or a landing that shook the street): seconds since it broke, where (street metres), how far it carries and how hard it hits, 1 the plain one. Age −1 for none. */
export type Shock = { age: number; s: number; o: number; reach: number; k: number };
export const QUIET: Readonly<Shock> = { age: -1, s: 0, o: 0, reach: SHOCK.reach, k: 1 };
/** What a voice of `power` (prowl.ts) sends out: how far, and how hard. */
export const carries = (power: number) => ({ reach: SHOCK.reach + SHOCK.more * Math.max(0, power - 0.25), k: 0.8 + 0.7 * power });
/** What coming down does, at `speed` m/s out of a drop of `drop` metres: nothing after a mere leap, then more the further he came (gliding is no gentler). */
export function slam(speed: number, drop: number) {
  const hard = Math.max(smooth(15, 34, speed), smooth(5, 34, drop));
  return { hard, reach: 9 + 17 * hard, k: 0.6 + 1.1 * hard };
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Seconds since the wave passed something `d` metres off (negative: not yet), or −1 past its reach. */
export const passed = (age: number, d: number, reach: number = SHOCK.reach) => (age < 0 || d > reach ? -1 : age - d / SHOCK.speed);
/** How strongly it is felt at `d` metres, 0..1. */
export const force = (d: number, reach: number = SHOCK.reach) => (d >= reach ? 0 : 1 - 0.75 * (d / reach));

export type Flinch = { hop: number; brace: number };
/** How someone `d` metres from it takes it; `rush` is the lion's speed going by (m/s): close and fast, they pull back too. */
export function flinch(age: number, d: number, rush: number, out: Flinch, reach: number = SHOCK.reach, hard = 1): Flinch {
  const t = passed(age, d, reach), k = force(d, reach);
  out.hop = t > 0 && t < SHOCK.hopFor ? 4 * SHOCK.hop * hard * k * (t / SHOCK.hopFor) * (1 - t / SHOCK.hopFor) : 0;
  const scared = t > 0 ? k * smooth(0, 0.12, t) * (1 - smooth(SHOCK.brace * 0.5, SHOCK.brace, t)) : 0;
  out.brace = Math.max(scared, 0.7 * smooth(8, 14, rush) * (1 - smooth(1.6, 4.2, d)));
  return out;
}

/** How far someone `ds, dO` metres from the lion steps out of its way: straight off it, to `room` metres clear. */
export function makeWay(ds: number, dO: number, room: number, out: { s: number; o: number }) {
  const d = Math.hypot(ds, dO), k = d < room ? (room - d) / Math.max(d, 0.05) : 0;
  out.s = Math.max(-room, Math.min(room, ds * k));
  out.o = Math.max(-room, Math.min(room, dO * k));
  return out;
}

/** The same out of the line he is seen along, for someone `ds, dO` from him: `eS, eO` is where the camera stands from him. */
export function clearView(ds: number, dO: number, eS: number, eO: number, room: number, out: { s: number; o: number }) {
  const len = eS * eS + eO * eO, t = len > 0.01 ? Math.min(1, Math.max(0, (ds * eS + dO * eO) / len)) : 0;
  if (t > 0) return makeWay(ds - eS * t, dO - eO * t, room, out);
  out.s = out.o = 0; // beyond him: in nobody's way
  return out;
}

/** A car on its springs: `dip` metres down, `v` its speed. Kicked by a landing on the roof or a roar. */
export type Springs = { dip: number; v: number };
export function stepSprings(c: Springs, dt: number): Springs {
  // ~2 Hz, well damped: down, up past level, still.
  const n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n;
  for (let i = 0; i < n; i++) {
    c.v += (-c.dip * 170 - c.v * 9) * h;
    c.dip += c.v * h;
  }
  c.dip = Math.min(0.16, Math.max(-0.08, c.dip));
  return c;
}

/** A car thrown off its wheels: metres up, and how fast. */
export type Hop = { y: number; v: number };
export function stepHop(h: Hop, dt: number): Hop {
  if (h.y <= 0 && h.v <= 0) return h;
  h.v -= 16 * dt;
  h.y += h.v * dt;
  if (h.y <= 0) h.y = h.v = 0;
  return h;
}

/** Where a leaf is thrown to: metres out from the roar, and up, `t` seconds after the wave took it. */
export function whirl(t: number, d: number, seed: number, out: { out: number; up: number; turn: number }, reach: number = SHOCK.reach) {
  const k = t > 0 ? force(d, reach) : 0, a = 1 - Math.exp(-2.6 * Math.max(0, t));
  out.out = k * (3 + 3 * seed) * a;
  out.up = k * 2.4 * Math.max(0, t) * Math.exp(-1.7 * Math.max(0, t)) * (0.7 + 0.6 * seed);
  out.turn = k * 9 * a * (seed > 0.5 ? 1 : -1);
  return out;
}
