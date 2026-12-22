/**
 * The street network the courier walks, pure: the loop, the side streets
 * that leave it, and the avenue round each side that joins their far ends
 * (world.ts SIDE_STREETS, AVENUE). Junctions are the graph's nodes. A route
 * is the shortest way from one street point to another as a list of legs,
 * each along one street; navigation.ts aims a few metres ahead along it.
 */
import { AVENUE, R, SIDE_STREETS, latitudeAt, loopGap, sideStreetAt, wrap, type SideStreet } from './world';

/** A point of the street plan: metres along the loop, metres right of it. */
export type Street = { s: number; offset: number };
export type Way = 1 | -1;

/** One street of the network. */
export type Line = { kind: 'loop' } | { kind: 'side'; street: SideStreet } | { kind: 'avenue'; side: Way };

/** A stretch along one street: `way` is toward +s, or on a side street away from the loop; from and to are s there, |offset| on a side street. */
export type Leg = { line: Line; from: number; to: number; way: Way };
export type Route = { legs: Leg[]; length: number };

/** The avenue's middle, |offset|. */
export const AVENUE_MID = (AVENUE.from + AVENUE.to) / 2;
/** Metres of true ground per metre of s along the avenue. */
const AVENUE_COS = Math.cos(AVENUE_MID / R);
/** Half the width walked: beyond these from a street's middle the courier is off it. */
export const REACH = { loop: 7, side: 5.4, avenue: 5 } as const;

const LOOP_LINE: Line = { kind: 'loop' };
const AVENUES: Record<Way, Line> = { 1: { kind: 'avenue', side: 1 }, [-1]: { kind: 'avenue', side: -1 } };
const SIDES: Line[] = SIDE_STREETS.map((street) => ({ kind: 'side', street }));
const N = SIDE_STREETS.length;

/** The street a point stands on, or null off the network (a courtyard, a lawn, the city beyond the avenue). */
export function streetUnder(at: Street): Line | null {
  const a = Math.abs(at.offset);
  if (a <= REACH.loop) return LOOP_LINE;
  if (Math.abs(a - AVENUE_MID) <= REACH.avenue) return AVENUES[at.offset > 0 ? 1 : -1];
  const side = sideStreetAt(at.s, at.offset);
  return side && a < AVENUE.from && Math.abs(side.across) <= REACH.side ? SIDES[SIDE_STREETS.indexOf(side.street)] : null;
}

/** The street a spot is reached from: the one it is on, or the nearest. */
export function streetFor(at: Street): Line {
  const on = streetUnder(at);
  if (on) return on;
  const a = Math.abs(at.offset), side = sideStreetAt(at.s, at.offset);
  const d = [a, side ? Math.abs(side.across) : Infinity, Math.abs(a - AVENUE_MID)];
  if (d[1] < Math.min(d[0], d[2]) && a < AVENUE.from && a > side!.street.from) return SIDES[SIDE_STREETS.indexOf(side!.street)];
  return d[0] <= d[2] ? LOOP_LINE : AVENUES[at.offset > 0 ? 1 : -1];
}

/** Where a spot lies along its street: s, or |offset| on a side street; and how far off its middle, metres. */
const along = (line: Line, at: Street) => (line.kind === 'side' ? Math.min(AVENUE_MID, Math.abs(at.offset)) : wrap(at.s));
function off(line: Line, at: Street): number {
  if (line.kind === 'loop') return Math.abs(at.offset);
  if (line.kind === 'avenue') return Math.abs(Math.abs(at.offset) - AVENUE_MID);
  return Math.abs(loopGap(at.s, line.street.s)) * Math.cos(latitudeAt(at.s, at.offset) / R);
}

// Nodes: i = side street i's end at the loop, N + i = its end on the avenue. Rings hold them in order of s.
type Ring = { line: Line; nodes: number[]; scale: number };
const byS = (a: number, b: number) => SIDE_STREETS[a % N].s - SIDE_STREETS[b % N].s;
const ids = Array.from({ length: N }, (_, i) => i);
const RINGS: Ring[] = [
  { line: LOOP_LINE, nodes: ids.slice().sort(byS), scale: 1 },
  ...([1, -1] as const).map((side): Ring => ({ line: AVENUES[side], nodes: ids.filter((i) => SIDE_STREETS[i].side === side).map((i) => N + i).sort(byS), scale: AVENUE_COS })),
];
const ringOf = (line: Line) => (line.kind === 'loop' ? RINGS[0] : line.kind === 'avenue' ? RINGS[line.side === 1 ? 1 : 2] : null);
const nodeS = (n: number) => SIDE_STREETS[n % N].s;

type Step = { node: number; length: number; line: Line; way: Way };
/** The steps from a point of a line to the nodes next to it, each way. */
function neighbours(line: Line, at: number, except = -1): Step[] {
  const ring = ringOf(line);
  if (!ring) {
    const i = SIDES.indexOf(line);
    return [{ node: i, length: at, line, way: -1 as Way }, { node: N + i, length: AVENUE_MID - at, line, way: 1 as Way }].filter((x) => x.node !== except);
  }
  return ([1, -1] as const).map((way) => {
    let node = -1, length = Infinity;
    for (const n of ring.nodes) {
      if (n === except) continue;
      const d = wrap((nodeS(n) - at) * way) * ring.scale;
      if (d < length) (length = d), (node = n);
    }
    return { node, length, line, way };
  });
}
const EDGES: Step[][] = Array.from({ length: 2 * N }, (_, n) => [
  ...neighbours(n < N ? LOOP_LINE : AVENUES[SIDE_STREETS[n - N].side], nodeS(n), n),
  ...neighbours(SIDES[n % N], n < N ? 0 : AVENUE_MID, n),
]);

/** Shortest ways from one point to every junction (Dijkstra; thirty nodes, so a plain scan beats a heap). */
export type Field = { from: Street; line: Line; at: number; prev: Way | 0; length: Float64Array; via: (Step & { before: number })[] };
export function fieldFrom(from: Street, prev: Way | 0 = 0, stick = 0): Field {
  const line = streetFor(from), at = along(line, from);
  const length = new Float64Array(2 * N).fill(Infinity), via: Field['via'] = [], done = new Uint8Array(2 * N);
  const offer = (step: Step, base: number, before: number) => {
    if (base + step.length < length[step.node]) (length[step.node] = base + step.length), (via[step.node] = { ...step, before });
  };
  // Turning back on the way it was going costs `stick` more: a tie never makes the courier dither.
  for (const step of neighbours(line, at)) offer(step, line.kind === 'loop' && prev && step.way !== prev ? stick : 0, -1);
  for (;;) {
    let n = -1;
    for (let i = 0; i < 2 * N; i++) if (!done[i] && length[i] < Infinity && (n < 0 || length[i] < length[n])) n = i;
    if (n < 0) return { from, line, at, prev, length, via };
    done[n] = 1;
    for (const step of EDGES[n]) offer(step, length[n], n);
  }
}

/** The way from the field's point to `to`: its last stretch either straight along the street they share, or from the junction that serves it best. */
function finish(field: Field, to: Street, stick = 0) {
  const line = streetFor(to), at = along(line, to), ring = ringOf(line);
  let best = Infinity, node = -1, way: Way = 1;
  if (line === field.line) {
    if (!ring) (best = Math.abs(at - field.at)), (way = at >= field.at ? 1 : -1);
    else
      for (const w of [1, -1] as const) {
        const d = wrap((at - field.at) * w) * ring.scale + (line.kind === 'loop' && field.prev && w !== field.prev ? stick : 0);
        if (d < best) (best = d), (way = w);
      }
  }
  for (const step of neighbours(line, at)) {
    const d = field.length[step.node] + step.length;
    if (d < best - 1e-9) (best = d), (node = step.node), (way = -step.way as Way);
  }
  return { line, at, node, way, length: best + off(line, to) + off(field.line, field.from) };
}

/** Walking distance by the streets to a spot, metres. */
export const lengthTo = (field: Field, to: Street): number => finish(field, to).length;

/** The shortest route by the streets from one spot to another. `prev` is the way it was going round the loop, kept unless turning back saves more than `stick` metres. */
export function routeBetween(from: Street, to: Street, prev: Way | 0 = 0, stick = 0): Route {
  const field = fieldFrom(from, prev, stick), end = finish(field, to, stick);
  const legs: Leg[] = [];
  const coord = (line: Line, n: number) => (line.kind === 'side' ? (n < N ? 0 : AVENUE_MID) : nodeS(n));
  let at = end.at;
  const add = (line: Line, start: number, way: Way) => {
    const next = legs[0];
    // Straight on through a junction is one leg.
    if (next && next.line === line && next.way === way) next.from = start;
    else legs.unshift({ line, from: start, to: at, way });
  };
  if (end.node < 0) legs.push({ line: end.line, from: field.at, to: end.at, way: end.way });
  else {
    add(end.line, coord(end.line, end.node), end.way);
    for (let n = end.node; n >= 0; n = field.via[n].before) {
      const v = field.via[n];
      at = coord(v.line, n);
      add(v.line, v.before < 0 ? field.at : coord(v.line, v.before), v.way);
    }
  }
  return { legs: legs.filter((l, i) => legLength(l) > 0.01 || i === legs.length - 1), length: end.length };
}

/** A leg's length, metres. */
export const legLength = (l: Leg) => (l.line.kind === 'side' ? Math.abs(l.to - l.from) : wrap((l.to - l.from) * l.way) * (l.line.kind === 'loop' ? 1 : AVENUE_COS));

/** The point `d` metres on from a leg's start, `lane` metres to the right of travel. */
export function legPoint(l: Leg, d: number, lane: number): Street {
  if (l.line.kind === 'loop') return { s: wrap(l.from + l.way * d), offset: l.way * lane };
  if (l.line.kind === 'avenue') return { s: wrap(l.from + (l.way * d) / AVENUE_COS), offset: l.line.side * AVENUE_MID + l.way * lane };
  const { street } = l.line, out = l.from + l.way * d, offset = street.side * out;
  // Heading right of the loop, the right hand points back along it.
  return { s: wrap(street.s - (street.side * l.way * lane) / Math.cos(latitudeAt(street.s, offset) / R)), offset };
}

/** Which way a route sets off round the loop, or 0 if it starts on another street. */
export const setsOff = (r: Route): Way | 0 => (r.legs[0].line.kind === 'loop' && legLength(r.legs[0]) > 0.5 ? r.legs[0].way : 0);
