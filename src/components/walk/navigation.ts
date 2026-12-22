/**
 * How the courier finds its way, pure. The autopilot does not beeline at its
 * target (a great circle runs straight through buildings); it walks the
 * streets like a person would, keeping to the right: the loop, the side
 * streets and the avenues behind them, whichever way is shortest
 * (network.ts), and only leaves them over the last few metres to reach a spot
 * beside one (the crossing by the Flatiron). Off the streets (where a player left it,
 * say behind a building) it plans a path back with A* over a one-metre grid
 * of the street plan. Look-ahead feelers steer it round anything solid on
 * the way, and a step that would end inside something slides along it
 * instead of stopping dead.
 *
 * Positions are unit vectors on the globe; headings are unit tangents there.
 * Distances here are metres on the planet (radius R); one metre of walking
 * is 1 / R radians of arc.
 */
import { AVENUE_MID, fieldFrom, legLength, legPoint, lengthTo, routeBetween, setsOff, streetUnder, type Route, type Street, type Way } from './network';
import { LOOP, R, SIDE_STREETS, ZONES, onLoop, toStreet, wrap, type Vec3 } from './world';

export const NAV = {
  /** Metres right of the centre line the courier keeps to while travelling (it keeps right). */
  lane: 1.2,
  /**
   * Along the Embarcadero it walks the promenade instead, either way: between the
   * park's hedge and fence (offset −0.5 to −3) and the river wall (≈ 8).
   */
  promenade: 4,
  /** Metres over which it drifts between the road lane and the promenade at the Embarcadero's ends. */
  drift: 10,
  /** How far ahead along the road the steering aims, metres. */
  look: 6,
  /** Shortest stretch, metres, over which it eases off the lane toward a spot beside the road. */
  join: 8,
  /** Keep going the way it already chose unless the other way is shorter by more than this, metres. */
  stick: 6,
  /** Feeler reach, metres, and the spacing of its samples (under a tree trunk's 1.4 m width). */
  feel: 4.9,
  feelStep: 0.7,
  /** How far along a planned path it aims, metres (pure pursuit). */
  pursue: 4,
  /** Off its path by more than this, metres, and it plans again. */
  stray: 4,
} as const;

export type { Street, Way };
export type Blocked = (p: Vec3) => boolean;

// ── Vectors ───────────────────────────────────────────────────────────

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const normalize = (a: Vec3): Vec3 => scale(a, 1 / (Math.hypot(...a) || 1));
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const smoothstep = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};

/** Great-circle angle between two unit vectors. */
export const arc = (a: Vec3, b: Vec3) => Math.acos(clamp(dot(a, b), -1, 1));

/** Project v onto the tangent plane at p and normalise. */
export function tangent(p: Vec3, v: Vec3): Vec3 {
  return normalize(add(v, scale(p, -dot(v, p))));
}

/** Rotate v about unit axis k by angle a (Rodrigues). */
export function rotate(v: Vec3, k: Vec3, a: number): Vec3 {
  const c = Math.cos(a), s = Math.sin(a);
  return add(add(scale(v, c), scale(cross(k, v), s)), scale(k, dot(k, v) * (1 - c)));
}

/** Signed angle from tangent a to tangent b about the local up p (positive = b is to the left). */
export function signedAngle(p: Vec3, a: Vec3, b: Vec3): number {
  return Math.atan2(dot(cross(a, b), p), dot(a, b));
}

/** Tangent `dir` at p turned by `angle` about the local up (positive = left). */
export const turned = (p: Vec3, dir: Vec3, angle: number): Vec3 => tangent(p, rotate(dir, p, angle));

/**
 * Walk `angle` radians of arc from p along `dir`; `carry` (a tangent at p,
 * usually the heading) is carried along so it stays tangent at the new spot.
 */
export function walkArc(p: Vec3, dir: Vec3, angle: number, carry: Vec3 = dir): { pos: Vec3; carried: Vec3 } {
  const axis = normalize(cross(p, dir));
  const pos = normalize(rotate(p, axis, angle));
  return { pos, carried: tangent(pos, rotate(carry, axis, angle)) };
}

// ── The road ──────────────────────────────────────────────────────────

const EMBARCADERO = ZONES.find((z) => z.name === 'embarcadero')!;

/**
 * The offset the courier keeps to at s, travelling `way`: its right-hand
 * lane, except on the Embarcadero's promenade (eased in and out over NAV.drift
 * metres at the zone's ends, so it never jinks sideways).
 */
export function laneAt(s: number, way: Way): number {
  const w = wrap(s);
  const into = Math.min(w - EMBARCADERO.from, EMBARCADERO.to - w); // metres inside the zone (negative = outside)
  const k = smoothstep(into / NAV.drift + 0.5);
  return way * NAV.lane + (NAV.promenade - way * NAV.lane) * k;
}

/**
 * Where to walk to reach a spot: the spot itself, except along the Embarcadero,
 * where the courier stays on the promenade side of the park's hedge and
 * fence (offset > −0.5) and reaches across for anything beyond it.
 */
export function approachable(to: Street): Street {
  const w = wrap(to.s);
  if (w < EMBARCADERO.from || w > EMBARCADERO.to) return to;
  return { s: to.s, offset: clamp(to.offset, -0.3, 7) };
}

/** Metres from s `from` to s `to` travelling `way` round the loop (always ≥ 0). */
export const wayGap = (from: number, to: number, way: Way) => wrap((to - from) * way);

/**
 * The point the courier aims at: a few metres further along the road the
 * chosen way, in its lane, easing over toward the target's offset as the
 * target nears (so it leaves the road on a curve, not a right angle). Within
 * `look` metres of the target it aims at the target itself.
 */
export function carrot(from: Street, goal: Street, way: Way): Street {
  const to = approachable(goal);
  const gap = wayGap(from.s, to.s, way);
  const ahead = Math.min(NAV.look, gap);
  const s = wrap(from.s + way * ahead);
  const lane = laneAt(s, way);
  const span = Math.max(NAV.join, Math.abs(to.offset - lane) * 1.3);
  const w = smoothstep(1 - (gap - ahead) / span);
  return { s, offset: lane + (to.offset - lane) * w };
}

/**
 * The point to aim at along a route: NAV.look metres on, in lane, round the corner onto the next street if
 * that is nearer than that; on the last stretch, over toward the target as carrot() does.
 */
export function aimAlong(from: Street, route: Route, goal: Street): Street {
  let d: number = NAV.look;
  for (let i = 0; i < route.legs.length; i++) {
    const leg = route.legs[i], len = legLength(leg), last = i === route.legs.length - 1;
    if (last && leg.line.kind === 'loop') {
      if (!i) return carrot(from, goal, leg.way);
      return carrot({ s: leg.from - leg.way * (NAV.look - d), offset: 0 }, goal, leg.way); // from as far back as it still is from the corner
    }
    if (last) {
      if (d >= len) return goal;
      const p = legPoint(leg, d, NAV.lane), span = Math.max(NAV.join, NAV.look);
      const w = smoothstep(1 - (len - d) / span);
      return { s: p.s + (wrap(goal.s - p.s + LOOP / 2) - LOOP / 2) * (leg.line.kind === 'side' ? w : 0), offset: p.offset + (goal.offset - p.offset) * (leg.line.kind === 'avenue' ? w : 0) };
    }
    if (d < len) {
      if (leg.line.kind !== 'loop') return legPoint(leg, d, NAV.lane);
      const s = wrap(leg.from + leg.way * d);
      return { s, offset: laneAt(s, leg.way) };
    }
    d -= len;
  }
  return goal;
}

/** The direction to walk from p to follow the streets to `target`, and the way that takes it round the loop (`prev`, the way it was going, off it). */
export function roadDirection(p: Vec3, heading: Vec3, target: Vec3, prev: Way): { dir: Vec3; way: Way } {
  const at = toStreet(p), goal = toStreet(target);
  const route = routeBetween(at, goal, prev, NAV.stick);
  const c = aimAlong(at, route, goal);
  const aim = onLoop(c.s, c.offset).dir;
  return { dir: arc(p, aim) < 1e-9 ? heading : tangent(p, aim), way: setsOff(route) || prev };
}

/** A stroll with nowhere to be: along the loop, in lane, or back to it by the streets. */
export function strollDirection(p: Vec3, heading: Vec3, way: Way): Vec3 {
  const at = toStreet(p);
  if (streetUnder(at)?.kind !== 'loop') return roadDirection(p, heading, onLoop(at.s, 0).dir, way).dir;
  const s = at.s + way * NAV.look;
  const aim = onLoop(s, laneAt(s, way)).dir;
  return arc(p, aim) < 1e-9 ? heading : tangent(p, aim);
}

/** Walking distance by the streets from one spot to another, metres. */
export const walkingDistance = (from: Street, to: Street) => lengthTo(fieldFrom(from), to);

/**
 * The nearest letter not yet delivered, by walking distance, as an index
 * (−1 if none). The current pick is kept unless another is clearly nearer,
 * so ties don't make the courier dither.
 */
export function nearestLetter(p: Vec3, letters: readonly Vec3[], skip: readonly boolean[], current = -1): number {
  const field = fieldFrom(toStreet(p));
  let best = -1, bestLen = Infinity, currentLen = Infinity;
  letters.forEach((l, i) => {
    if (skip[i]) return;
    const len = lengthTo(field, toStreet(l));
    if (i === current) currentLen = len;
    if (len < bestLen) { bestLen = len; best = i; }
  });
  return currentLen <= bestLen + 10 ? current : best;
}

/** Street-plan distance between two points, metres (s wraps round the loop). */
export function streetDistance(a: Street, b: Street): number {
  const ds = wrap(b.s - a.s + LOOP / 2) - LOOP / 2;
  return Math.hypot(ds, b.offset - a.offset);
}

/**
 * Where to rejoin the streets when off them, heading for `to`: of the loop a little way on, the side streets
 * either side and the avenue behind (from deep in a block), the one that makes the whole walk shortest; or the target itself when
 * that is close.
 */
export function rejoinGoal(from: Street, to: Street, way: Way): Street {
  if (streetDistance(from, to) < 25) return to;
  const a = Math.abs(from.offset), side = from.offset < 0 ? -1 : 1;
  const ahead = Math.min(wayGap(from.s, to.s, way), clamp(a * 0.7, 10, 30)), s = wrap(from.s + way * ahead);
  const spots: Street[] = [{ s, offset: laneAt(s, way) }];
  if (a > 40) spots.push({ s: from.s, offset: side * AVENUE_MID });
  for (const x of SIDE_STREETS) if (x.side === side && Math.abs(wrap(from.s - x.s + LOOP / 2) - LOOP / 2) < 60) spots.push({ s: x.s, offset: side * clamp(a, x.from + 2, AVENUE_MID - 6) });
  let best = spots[0], len = Infinity;
  for (const q of spots) {
    const l = streetDistance(from, q) * 1.6 + walkingDistance(q, to); // off the streets is slower going
    if (l < len) (len = l), (best = q);
  }
  return best;
}

// ── Path planning ─────────────────────────────────────────────────────

/** A small binary min-heap of cell indices keyed by cost. */
function heap() {
  const keys: number[] = [], vals: number[] = [];
  return {
    get size() { return keys.length; },
    push(k: number, v: number) {
      let i = keys.length;
      keys.push(k); vals.push(v);
      while (i > 0) {
        const up = (i - 1) >> 1;
        if (keys[up] <= keys[i]) break;
        [keys[up], keys[i]] = [keys[i], keys[up]];
        [vals[up], vals[i]] = [vals[i], vals[up]];
        i = up;
      }
    },
    pop(): number {
      const top = vals[0];
      const k = keys.pop()!, v = vals.pop()!;
      if (keys.length) {
        keys[0] = k; vals[0] = v;
        for (let i = 0; ;) {
          const l = 2 * i + 1, r = l + 1;
          let m = i;
          if (l < keys.length && keys[l] < keys[m]) m = l;
          if (r < keys.length && keys[r] < keys[m]) m = r;
          if (m === i) break;
          [keys[m], keys[i]] = [keys[i], keys[m]];
          [vals[m], vals[i]] = [vals[i], vals[m]];
          i = m;
        }
      }
      return top;
    },
  };
}

const NEIGHBOURS: [number, number, number][] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];

/**
 * A* over a one-metre grid of the street plan, from `from` to `to`, round
 * anything `blocked`. Cells beside a wall cost extra, so the path keeps a
 * body's width off buildings; diagonals never cut a corner. Cells are only
 * tested when the search reaches them. Returns street points from start to
 * goal (the exact goal last), or null if there is no way within the window.
 */
export function planPath(from: Street, to: Street, blocked: Blocked, margin = 24, budget = 12000): Street[] | null {
  const s0 = Math.round(from.s);
  const di = Math.round(wrap(to.s - s0 + LOOP / 2) - LOOP / 2);
  const fo = Math.round(from.offset), go = Math.round(to.offset);
  const iMin = Math.min(0, di) - margin, iMax = Math.max(0, di) + margin;
  const oMin = Math.min(fo, go) - margin, oMax = Math.max(fo, go) + margin;
  const H = oMax - oMin + 1, size = (iMax - iMin + 1) * H;
  if (size > 250000) return null;
  const cell = new Uint8Array(size); // 0 untested, 1 free, 2 solid
  const index = (i: number, o: number) => (i - iMin) * H + (o - oMin);
  const inside = (i: number, o: number) => i >= iMin && i <= iMax && o >= oMin && o <= oMax;
  const free = (i: number, o: number) => {
    if (!inside(i, o)) return false;
    const k = index(i, o);
    if (!cell[k]) cell[k] = blocked(onLoop(s0 + i, o).dir) ? 2 : 1;
    return cell[k] === 1;
  };
  const besideWall = (i: number, o: number) => !free(i + 1, o) || !free(i - 1, o) || !free(i, o + 1) || !free(i, o - 1);
  const h = (i: number, o: number) => {
    const a = Math.abs(di - i), b = Math.abs(go - o);
    return Math.max(a, b) + (Math.SQRT2 - 1) * Math.min(a, b);
  };
  const g = new Float64Array(size).fill(Infinity);
  const came = new Int32Array(size).fill(-1);
  const done = new Uint8Array(size);
  const open = heap();
  const start = index(0, fo);
  g[start] = 0;
  open.push(h(0, fo), start);
  let found = -1;
  for (let n = 0; open.size && n < budget; n++) {
    const k = open.pop();
    if (done[k]) continue;
    done[k] = 1;
    const i = Math.floor(k / H) + iMin, o = (k % H) + oMin;
    if (Math.abs(i - di) <= 1 && Math.abs(o - go) <= 1) { found = k; break; }
    for (const [a, b, len] of NEIGHBOURS) {
      const ni = i + a, no = o + b;
      if (!free(ni, no)) continue;
      if (a && b && (!free(i + a, o) || !free(i, o + b))) continue;
      const nk = index(ni, no);
      const cost = g[k] + len + (besideWall(ni, no) ? 0.8 : 0);
      if (cost < g[nk]) {
        g[nk] = cost;
        came[nk] = k;
        open.push(cost + h(ni, no), nk);
      }
    }
  }
  if (found < 0) return null;
  const path: Street[] = [];
  for (let k = found; k >= 0; k = came[k]) path.push({ s: wrap(s0 + Math.floor(k / H) + iMin), offset: (k % H) + oMin });
  path.reverse();
  path[0] = { ...from };
  path.push({ ...to });
  return path;
}

/**
 * Follow a planned path (pure pursuit): find where along it the courier is
 * (never going back past `from`), then aim at the furthest point of it
 * within NAV.pursue metres. `stray` is how far off the path it has got;
 * `done` once it stands at the end.
 */
export function pursue(at: Street, path: readonly Street[], from = 0): { aim: Street; index: number; stray: number; done: boolean } {
  let index = from, stray = Infinity;
  for (let k = from; k < Math.min(path.length, from + 24); k++) {
    const d = streetDistance(at, path[k]);
    if (d < stray) { stray = d; index = k; }
  }
  let aim = index;
  while (aim + 1 < path.length && streetDistance(at, path[aim + 1]) <= NAV.pursue) aim++;
  return { aim: path[aim], index, stray, done: streetDistance(at, path[path.length - 1]) < 1.5 };
}

// ── Feelers ───────────────────────────────────────────────────────────

/** Free metres ahead of p along `dir` before something solid (NAV.feel if clear). */
export function clearance(p: Vec3, dir: Vec3, blocked?: Blocked, reach: number = NAV.feel): number {
  if (!blocked) return reach;
  const axis = normalize(cross(p, dir));
  for (let d = NAV.feelStep; d <= reach + 1e-9; d += NAV.feelStep) {
    if (blocked(normalize(rotate(p, axis, d / R)))) return d - NAV.feelStep;
  }
  return reach;
}

/** Relative turns tried, nearest first: a fan right round. */
const FAN = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.25, -1.25, 1.6, -1.6, 2.0, -2.0, 2.5, -2.5, Math.PI];

/**
 * Pick a clear direction close to `want` (context steering): every fan
 * direction scores for pointing where it wants to go, loses for what its
 * feeler hits, and wins a little for agreeing with last frame's choice so
 * the courier doesn't twitch between two gaps. A clear `want` is taken as is.
 */
export function steer(p: Vec3, want: Vec3, blocked?: Blocked, prev?: Vec3 | null, reach: number = NAV.feel): { dir: Vec3; clear: number } {
  const r = clamp(reach, 1.4, NAV.feel);
  const straight = clearance(p, want, blocked, r);
  if (straight >= r) return { dir: want, clear: NAV.feel };
  const keep = prev ? tangent(p, prev) : null;
  let best = { dir: want, clear: straight }, bestScore = -Infinity;
  for (const a of FAN) {
    const dir = a ? turned(p, want, a) : want;
    const clear = a ? clearance(p, dir, blocked, r) : straight;
    const tight = 1 - clear / r;
    const score = Math.cos(a) - 2.5 * tight * tight - (clear < 1 ? 4 : 0) + (keep ? 0.3 * dot(dir, keep) : 0);
    if (score > bestScore) { bestScore = score; best = { dir, clear: clear >= r ? NAV.feel : clear }; }
  }
  return best;
}

/** Which side (1 = left, −1 = right) is more open, for turning away from a wall. */
export function clearerSide(p: Vec3, heading: Vec3, blocked?: Blocked): Way {
  const left = clearance(p, turned(p, heading, 1), blocked) + clearance(p, turned(p, heading, 0.5), blocked);
  const right = clearance(p, turned(p, heading, -1), blocked) + clearance(p, turned(p, heading, -0.5), blocked);
  return left >= right ? 1 : -1;
}

/** Slide angles tried when the straight step is blocked (the step shrinks by their cosine). */
const SLIDE = [0.35, 0.7, 1.05, 1.4];

/**
 * Take a step of `angle` radians (negative = backwards) along `heading`. If
 * it would end inside something, project it onto the nearest free direction
 * instead (the slide along a wall), preferring the side `prefer` points to.
 * Returns where it ended, the heading carried there (still facing the way it
 * faced, so sliding never turns the lion), and the arc actually walked.
 */
export function slideStep(p: Vec3, heading: Vec3, angle: number, blocked?: Blocked, prefer?: Vec3): { pos: Vec3; heading: Vec3; moved: number } {
  if (!angle) return { pos: p, heading, moved: 0 };
  const dir = angle > 0 ? heading : scale(heading, -1);
  const len = Math.abs(angle);
  const go = (d: Vec3, l: number) => {
    const w = walkArc(p, d, l, heading);
    return blocked?.(w.pos) ? null : { pos: w.pos, heading: w.carried, moved: l };
  };
  const straight = go(dir, len);
  if (straight) return straight;
  const towards = prefer ?? dir;
  for (const a of SLIDE) {
    const l = turned(p, dir, a), r = turned(p, dir, -a);
    const lean = dot(l, towards) - dot(r, towards);
    // Head-on, either side is as good as the other: take the more open one.
    const left = Math.abs(lean) > 1e-6 ? lean > 0 : clearance(p, l, blocked) >= clearance(p, r, blocked);
    const order = left ? [l, r] : [r, l];
    for (const d of order) {
      const hit = go(d, len * Math.cos(a));
      if (hit) return hit;
    }
  }
  return { pos: p, heading, moved: 0 };
}
