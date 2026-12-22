/**
 * The margin: what stands behind and between the street plan's own buildings, out to the perimeter avenue.
 * The hand-made fronts (layout.ts) line the main street and part of every side street; behind them the ground
 * was bare: a tan moat round a ringed town, the largest single shape on the globe, and from any corner you saw
 * that the street was one building deep.
 *
 * Here every block is closed the way real ones are. Along each of its edges a row of lots stands shoulder to
 * shoulder: on the avenue, down both sides of every side street, and in the gaps the plan leaves in its own
 * main-street fronts. Every lot keeps clear of the plan's buildings and of the streets. Inside is what is
 * left: rear yards (world.ts inYard, painted by ground.ts) with garden trees. What stands there follows the
 * stretch of loop it backs onto:
 *
 *   city   rowhouses and slabs, fabric.ts's own lots in the dress of the city they stand in.
 *   park   the hilltop park's trees, across from the painted ladies.
 *   bay    nothing: open water.
 *
 * Pure and computed once, like fabric.ts: the parts go to buildParts with the
 * rest (no new draws: the same shapes), and marginBlocked answers collision.
 */
import { mulberry32 } from './kit';
import { CAP, capFrame, lotHeight, lotMass, lotParts, treeParts, type Lot, type Side } from './fabric';
import { buildWorld, outline, overlapping, standing, type Rect } from './layout';
import { coverOf, massesNear, massesOf, pointIn } from './masses';
import type { PlacedPart, PropFrame } from './render';
import { DOWNTOWN, K, LOOP, R, SIDE, SIDE_STREETS, SQUARE, groundAt, inYard, loopGap, norm, onLoop, onSideStreet, toStreet, wrap, zoneAt, type Vec3 } from './world';

export const MARGIN = {
  /** The avenue's row: its fronts stand here, |offset| metres, behind the avenue's sidewalk. */
  avenue: CAP.from - 1.5,
  /** Lots: the widths a rowhouse and a slab may take and how deep they stand, metres; the narrowest gap worth filling. */
  rowhouse: [5.4, 7.2],
  slab: [11, 16],
  depth: [9.5, 13],
  least: 4.6,
  /** Between neighbours, and between a lot and the plan's own buildings (metres). */
  party: 0.12,
  clear: 0.3,
  /** The view from the square's walk out to the arch and the Flatiron stays open this far either side of the axis (metres). */
  axis: 15,
  /** The hilltop park, raw plan s (layout.ts RAW units), left of the road only: ground.ts G.park lays its lawn. */
  park: [320, 382],
  /** Trees: grid spacing in the park and in the yards, and how far a garden tree keeps from any wall, its crown's radius (metres). */
  grove: 7.5,
  garden: 6.5,
  gardenClear: 3,
  /** The most storeys a lot stands. */
  city: 5,
} as const;

export type MarginKind = 'city' | 'park' | 'bay';

/** What the margin holds behind the loop at s (metres) on `side` (1 right of travel, −1 left). */
export function marginKind(s: number, side: Side): MarginKind {
  const raw = wrap(s) / K;
  if (side < 0 && raw >= MARGIN.park[0] && raw <= MARGIN.park[1]) return 'park';
  return side > 0 && zoneAt(s) === 'embarcadero' ? 'bay' : 'city';
}

/** Where the main street's fronts stand at s, |offset| metres. */
export function frontAt(s: number, side: Side): number {
  const z = zoneAt(s);
  if (z === 'square' || z === 'square-east') return SQUARE.depth + SQUARE.avenue + 2.2;
  return z === 'embarcadero' && side < 0 ? -DOWNTOWN + 2 : 11.5;
}

/** Does a rectangle standing in `frame` (w × d) come within `gap` of any of them? */
export const touchesPlan = (rects: readonly Rect[], frame: PropFrame, w: number, d: number, gap: number = MARGIN.clear): boolean => rects.some((r) => overlapping(r, { frame, hx: w / 2, hz: d / 2 }, gap));

export type MarginPlan = { lots: Lot[]; placed: PlacedPart[]; solids: { frame: PropFrame; hx: number; hz: number; s: number; side: Side }[]; trees: number; gardens: number };

/** One edge of a block: `length` metres to line with lots; where a w × d lot stands with its front's middle at `u` along it, and which way (frame z) that front faces. */
type Edge = { side: Side; length: number; at: (u: number, d: number) => PropFrame; front: 1 | -1; detail: Lot['detail']; ok: (p: { s: number; offset: number }) => boolean };

/** The frame of a lot on a side street: x runs along the street, z along the loop. */
function sideFrame(s: number, offset: number): PropFrame {
  const a = onLoop(s, offset - 0.05).dir, b = onLoop(s, offset + 0.05).dir;
  const y = onLoop(s, offset).dir, m = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  // right (the meridian) = forward × up on the loop; here z is the loop's forward and x = y × z is minus the meridian.
  const z: Vec3 = [y[1] * m[2] - y[2] * m[1], y[2] * m[0] - y[0] * m[2], y[0] * m[1] - y[1] * m[0]];
  const x: Vec3 = [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]];
  return { origin: y.map((v) => v * R) as Vec3, x, y, z };
}

/** Every block edge to line, in the order they get their pick of the ground: the main street's gaps, the avenue, the side streets. */
function edges(): Edge[] {
  const out: Edge[] = [];
  for (const side of [1, -1] as const) {
    const streets = SIDE_STREETS.filter((x) => x.side === side).sort((a, b) => a.s - b.s);
    streets.forEach((x, i) => {
      const next = i + 1 < streets.length ? streets[i + 1]!.s : streets[0]!.s + LOOP, from = x.s;
      // Main street: metres along the road's own line at its fronts.
      out.push({
        side, length: next - from, front: -side as 1 | -1, detail: 'near',
        at: (u, d) => capFrame(wrap(from + u), side * (frontAt(wrap(from + u), side) + d / 2)),
        ok: (p) => Math.abs(p.offset) >= frontAt(p.s, side) - 0.45 && !(zoneAt(p.s).startsWith('square') && Math.abs(loopGap(p.s, 0)) < MARGIN.axis),
      });
      const cos = Math.cos(MARGIN.avenue / R);
      out.push({
        side, length: (next - from) * cos, front: side, detail: 'near',
        at: (u, d) => capFrame(wrap(from + u / cos), side * (MARGIN.avenue - d / 2)),
        ok: () => true,
      });
    });
    for (const x of streets)
      for (const way of [1, -1] as const) {
        const lo = x.from + 4, stand = SIDE.half + 0.15;
        out.push({
          side, length: MARGIN.avenue - lo, front: -way as 1 | -1, detail: 'near',
          at: (u, d) => {
            const o = side * (lo + u);
            return sideFrame(wrap(x.s + (way * (stand + d / 2)) / Math.cos(o / R)), o);
          },
          ok: () => true,
        });
      }
  }
  return out;
}

/** Plan the margin: pure, deterministic. `small` thins the trees and roofs; the buildings stay, so collision is the same everywhere. */
export function planMargin(opts: { small: boolean }): MarginPlan {
  const { small } = opts;
  const plan = standing();
  const taken: Rect[] = [...plan];
  const lots: MarginPlan['lots'] = [], placed: PlacedPart[] = [], solids: MarginPlan['solids'] = [];
  let seq = 0;

  edges().forEach((e, n) => {
    const r = mulberry32(100003 + n * 7919);
    // What stands near `u`, found once for all the widths tried there. (Lots are pushed to `taken` only between tries.)
    let nearU = NaN, close: { q: Rect; gap: number }[] = [];
    const closeTo = (u: number) => {
      if (u === nearU) return close;
      const [x, y, z] = e.at(u, 8).origin;
      nearU = u;
      close = [];
      taken.forEach((q, i) => {
        const o = q.frame.origin;
        if (Math.abs(o[0] - x) < 60 && Math.abs(o[1] - y) < 60 && Math.abs(o[2] - z) < 60) close.push({ q, gap: i < plan.length ? MARGIN.clear : MARGIN.party });
      });
      return close;
    };
    const fits = (u: number, w: number, d: number): { rect: Rect; s: number; offset: number } | null => {
      const frame = e.at(u + w / 2, d), rect: Rect = { frame, hx: w / 2, hz: d / 2 };
      if (closeTo(u).some(({ q, gap }) => overlapping(q, rect, gap))) return null; // the cheapest test first
      const c = toStreet(frame.origin);
      if (marginKind(c.s, e.side) !== 'city') return null;
      for (const p of outline(rect)) {
        const a = Math.abs(p.offset);
        if (p.offset * e.side <= 0 || a > MARGIN.avenue + 0.6 || a < frontAt(p.s, e.side) - 0.45 || !e.ok(p)) return null;
        if (marginKind(p.s, e.side) !== 'city' || groundAt(p.s, p.offset) === 'water' || onSideStreet(p.s, p.offset)) return null;
      }
      return { rect, s: c.s, offset: c.offset };
    };
        for (let u = 0; u < e.length - MARGIN.least; ) {
      const slab = r() < 0.4, [wLo, wHi] = slab ? MARGIN.slab : MARGIN.rowhouse, want = wLo + r() * (wHi - wLo), deep = MARGIN.depth[0] + r() * (MARGIN.depth[1] - MARGIN.depth[0]), roll = r();
      let got: ReturnType<typeof fits> = null, w = want;
      // As wide as it would like, or as wide as there is room for; shallower where something stands behind.
      for (const d of [deep, 7.5]) {
        for (w = want; !got && w >= MARGIN.least; w -= w > 9 ? 1.5 : 0.6) got = fits(u, w, d);
        if (got) break;
      }
      if (!got) { u += 0.5; continue; }
      w = got.rect.hx * 2;
      const kind = w > 9 ? 'slab' : 'rowhouse';
      const lot: Lot = {
        side: e.side, row: -1, col: n, strip: 0, kind, s: got.s, offset: got.offset, w, d: got.rect.hz * 2,
        storeys: kind === 'rowhouse' ? (roll < 0.15 ? 2 : roll < 0.7 ? 3 : 4) : Math.min(MARGIN.city, 4 + Math.floor(roll * 2)),
        front: e.front, corner: 0, detail: e.detail,
        slot: { sA: got.s, sB: got.s, aLo: Math.abs(got.offset), aHi: Math.abs(got.offset) },
        frame: got.rect.frame, seed: (90001 + seq++ * 7919) >>> 0,
      };
      lots.push(lot);
      taken.push(got.rect);
      u += w + MARGIN.party;
    }
  });

  // The walls, now that everything that could hide one stands: the plan's buildings and every other lot, whichever
  // row it is in. An end on a side street gets the shops and the cornice round its corner.
  const built = massesOf(buildWorld()), boxes = lots.map(lotMass);
  lots.forEach((l, i) => {
    const reach = Math.hypot(l.w, l.d) / 2 + 2, mid = pointIn(l.frame, 0, 1, 0);
    const near = massesNear(built, mid, reach + 4).concat(massesNear(boxes, mid, reach).filter((m) => m !== boxes[i]));
    const corner = ([-1, 1] as const).find((way) => {
      const at = toStreet([0, 1, 2].map((k) => l.frame.origin[k]! + l.frame.x[k]! * way * (l.w / 2 + 2)) as Vec3);
      return !!onSideStreet(at.s, at.offset);
    });
    const lot: Lot = (lots[i] = { ...l, corner: corner ?? 0, cover: [coverOf(l, lotHeight(l), -1, near), coverOf(l, lotHeight(l), 1, near)] });
    for (const part of lotParts(lot, small)) placed.push({ frame: lot.frame, part });
    solids.push({ frame: lot.frame, hx: lot.w / 2, hz: lot.d / 2, s: lot.s, side: lot.side });
  });

  // Trees: the park's woods, and a few in the yards, on a jittered grid, clear of whatever stands there.
  const r = mulberry32(7001);
  const count = { park: 0, city: 0, bay: 0 };
  for (const side of [1, -1] as const)
    for (const kind of ['park', 'city'] as const) {
      const step = kind === 'park' ? MARGIN.grove : MARGIN.garden;
      for (let a = kind === 'park' ? 45 : 18; a < 77; a += step) {
        const m = Math.round((LOOP * Math.cos(a / R)) / step);
        for (let j = 0; j < m; j++) {
          const jit = r(), jit2 = r(), keep = r();
          if (keep > (kind === 'park' ? (small ? 0.5 : 0.8) : small ? 0.35 : 0.7)) continue;
          const s = ((j + 0.3 + 0.4 * jit) / m) * LOOP, offset = side * (a + (jit2 - 0.5) * step * 0.4);
          if (marginKind(s, side) !== kind || (kind === 'city' && !inYard(s, offset)) || onSideStreet(s, offset)) continue;
          const frame = { ...capFrame(s, offset), tree: true };
          if (touchesPlan(taken, frame, 0.7, 0.7, kind === 'park' ? 2 : MARGIN.gardenClear)) continue;
          for (const part of treeParts(7001 + seq++, small || kind === 'city')) placed.push({ frame, part });
          solids.push({ frame, hx: 0.35, hz: 0.35, s: wrap(s), side });
          count[kind]++;
        }
      }
    }
  return { lots, placed, solids, trees: count.park, gardens: count.city };
}

const plans = new Map<boolean, MarginPlan>();
const planned = (small: boolean) => {
  let p = plans.get(small);
  if (!p) plans.set(small, (p = planMargin({ small })));
  return p;
};

/** The margin's parts, placed: hand them to buildParts with buildWorld()'s and the fabric's. */
export const marginParts = (opts: { small: boolean }): readonly PlacedPart[] => planned(opts.small).placed;

/** Counts, for budgets and tests. */
export function marginInfo(opts: { small: boolean }) {
  const p = planned(opts.small);
  return { lots: p.lots.length, trees: p.trees, gardens: p.gardens, instances: p.placed.length, shapes: [...new Set(p.placed.map((x) => x.part.shape))].sort() };
}

/** Is this point of the planet (a direction) inside a margin building or a park tree's trunk? For collision, like fabricBlocked. */
export function marginBlocked(p: Vec3): boolean {
  const st = toStreet(p);
  const a = Math.abs(st.offset);
  if (a < 10 || a > CAP.from) return false;
  const side: Side = st.offset > 0 ? 1 : -1;
  const l = Math.hypot(...p) || 1;
  const at = p.map((v) => (v / l) * R) as Vec3;
  for (const s of planned(false).solids) {
    if (s.side !== side || Math.abs(loopGap(s.s, st.s)) > 20) continue;
    const v = [0, 1, 2].map((i) => at[i] - s.frame.origin[i]);
    const lx = v[0] * s.frame.x[0] + v[1] * s.frame.x[1] + v[2] * s.frame.x[2];
    const lz = v[0] * s.frame.z[0] + v[1] * s.frame.z[1] + v[2] * s.frame.z[2];
    if (Math.abs(lx) < s.hx && Math.abs(lz) < s.hz) return true;
  }
  return false;
}
