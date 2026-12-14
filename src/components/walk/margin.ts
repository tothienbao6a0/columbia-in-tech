/**
 * The margin: the belt between the street plan and the city. Every prop of
 * the plan (layout.ts) stands within ~73 m of the loop and the city's caps
 * (fabric.ts) begin at CAP.from = 80 m, but most of the plan stays inside
 * 35 m. That left a bare band 40 m wide all round the planet: plaza paving on
 * campus, a sidewalk 70 m wide on the streets. From the orb it was the
 * largest single shape on the globe (a tan moat round a ringed town), the
 * dive fell over it, and from a roof it was the view.
 *
 * Here it is built up the way the real neighbourhood is behind its fronts:
 * two strips of lots each side, in blocks with cross streets between, every
 * lot kept clear of the plan's own buildings. What stands there follows the
 * stretch of loop it backs onto:
 *
 *   campus      the rest of McKim, Mead & White's campus: brick halls with
 *               limestone trim under hipped copper roofs.
 *   streets     rowhouses and pre-war slabs, fabric.ts's own lots, kept low
 *               (they sink below the street's horizon; from a roof or orbit
 *               they close the gap to the city).
 *   riverside   Riverside Park inland (trees); nothing on the Hudson side.
 *   park        Morningside Park's woods, both sides.
 *
 * Pure and computed once, like fabric.ts: the parts go to buildParts with the
 * rest (no new draws: the same shapes), and marginBlocked answers collision.
 */
import { box, mulberry32, pyramid, type Part, type Tone } from './kit';
import { CAP, capFrame, fitRect, lotParts, lotWidths, rectOutline, sDiff, treeParts, type Lot, type Side } from './fabric';
import { placedProps } from './layout';
import type { PlacedPart, PropFrame } from './render';
import { K, LOOP, R, toStreet, wrap, zoneAt, type Vec3 } from './world';

export const MARGIN = {
  /** The two strips of lots each side, |offset| bands (metres): back to back, a rear gap between. */
  strips: [
    [45, 60.5],
    [62, CAP.from - 1.5],
  ] as const,
  /** A block's length along its strip's outer edge, and the cross street between blocks (metres). */
  block: 42,
  cross: 7,
  /** How far every lot keeps from the plan's own buildings (metres). */
  clear: 2.5,
  /** Morningside Park's woods, raw plan s (layout.ts RAW units): ground.ts G.park lays its lawn. */
  park: [318, 382] as const,
  /** Park trees: grid spacing (metres). */
  grove: 7.5,
  /** Storeys: campus halls and street lots. */
  hall: [3, 5] as const,
  city: 5,
} as const;

export type MarginKind = 'campus' | 'city' | 'park' | 'river';

/** What the margin holds behind the loop at s (metres) on `side` (1 right of travel, −1 left). */
export function marginKind(s: number, side: Side): MarginKind {
  const raw = wrap(s) / K;
  if (raw >= MARGIN.park[0] && raw <= MARGIN.park[1]) return 'park';
  switch (zoneAt(s)) {
    case 'college-walk':
    case 'campus-east':
      return 'campus';
    case 'riverside':
      return side > 0 ? 'river' : 'park';
    default:
      return 'city';
  }
}

/** A box in plan space: s range (metres, as signed distance from `s`) and signed offset range. */
type PlanBox = { s: number; ds0: number; ds1: number; o0: number; o1: number };

/** The ground box every rigid prop of the plan covers, grown by MARGIN.clear. */
export function planBoxes(): PlanBox[] {
  const out: PlanBox[] = [];
  for (const { pl, prop, frame } of placedProps()) {
    if (frame.bent) continue; // laid along the road: the walk, the river wall, the gates (all within 10 m)
    const k = frame.scale ?? 1;
    const [fx, fz] = prop.footprint;
    let ds0 = Infinity, ds1 = -Infinity, o0 = Infinity, o1 = -Infinity;
    for (const [ux, uz] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const p = [0, 1, 2].map((i) => frame.origin[i] + frame.x[i] * ux * fx * k + frame.z[i] * uz * fz * k) as Vec3;
      const st = toStreet(p);
      const d = sDiff(st.s, pl.s);
      ds0 = Math.min(ds0, d);
      ds1 = Math.max(ds1, d);
      o0 = Math.min(o0, st.offset);
      o1 = Math.max(o1, st.offset);
    }
    const c = MARGIN.clear;
    out.push({ s: pl.s, ds0: ds0 - c, ds1: ds1 + c, o0: o0 - c, o1: o1 + c });
  }
  return out;
}

/** Does a rectangle standing in `frame` (w × d, on `side`) touch any of the boxes? */
export function touchesPlan(boxes: readonly PlanBox[], frame: PropFrame, side: Side, w: number, d: number): boolean {
  const pts = rectOutline(frame, side, w, d).map((p) => ({ s: p.s, o: side * p.a }));
  const o0 = Math.min(...pts.map((p) => p.o)), o1 = Math.max(...pts.map((p) => p.o));
  for (const b of boxes) {
    if (o1 < b.o0 || o0 > b.o1) continue;
    const ds = pts.map((p) => sDiff(p.s, b.s));
    if (Math.max(...ds) < b.ds0 || Math.min(...ds) > b.ds1) continue;
    return true;
  }
  return false;
}

const HALL_BODY: readonly Tone[] = ['brick', 'brick', 'brick', 'limestone'];

/**
 * A campus hall on its lot, in the lot's frame: a brick (or limestone) body sunk 1 m, a granite base, a
 * limestone cornice, a window band per storey on both long faces, a hipped copper (or slate) roof and a
 * chimney at each end.
 */
export function hallParts(lot: Lot): Part[] {
  const r = mulberry32(lot.seed);
  const { w, d, storeys } = lot;
  const h = storeys * 3.4 + 0.6;
  const body = HALL_BODY[Math.floor(r() * HALL_BODY.length) % HALL_BODY.length];
  const trim: Tone = body === 'brick' ? 'limestone' : 'granite';
  const parts: Part[] = [
    box(0, -1, 0, w, h + 1, d, body),
    box(0, -1, 0, w + 0.16, 2.4, d + 0.16, 'granite'),
    box(0, h - 0.45, 0, w + 0.5, 0.45, d + 0.5, trim),
    pyramid(0, h, 0, w - 0.3, Math.min(4.5, d * 0.38), d - 0.3, r() < 0.6 ? 'copper' : 'slate'),
  ];
  // Chimneys at both ends of the ridge.
  for (const sx of [-1, 1]) parts.push(box(sx * (w / 2 - 2.2), h, 0, 1, 3.2, 1.2, body));
  for (let k = 0; k < storeys; k++) parts.push(box(0, 1.9 + k * 3.4, 0, w - 1.6, 1.5, d + 0.1, 'glass'));
  return parts;
}

export type MarginPlan = { lots: (Lot & { hall: boolean })[]; placed: PlacedPart[]; solids: { frame: PropFrame; hx: number; hz: number; s: number; side: Side }[]; trees: number };

/** Plan the whole margin. Pure and deterministic. */
export function planMargin(opts: { small: boolean }): MarginPlan {
  const { small } = opts;
  const boxes = planBoxes();
  const lots: MarginPlan['lots'] = [];
  const placed: PlacedPart[] = [];
  const solids: MarginPlan['solids'] = [];
  let trees = 0;
  let seq = 0;

  for (const side of [1, -1] as const) {
    MARGIN.strips.forEach(([aLo, aHi], strip) => {
      const cosHi = Math.cos(aHi / R);
      // Blocks round the planet at this strip, ~MARGIN.block long at its outer edge, cross streets between.
      const n = Math.round((LOOP * cosHi) / (MARGIN.block + MARGIN.cross));
      const pitch = LOOP / n;
      const gap = MARGIN.cross / cosHi;
      const phase = pitch * (side > 0 ? 0.31 : 0.77) + strip * pitch * 0.5;
      for (let col = 0; col < n; col++) {
        const sA = phase + col * pitch + gap / 2, sB = sA + pitch - gap;
        const r = mulberry32((side > 0 ? 1 : 2) * 100003 + strip * 7919 + col * 104729);
        const kind = marginKind((sA + sB) / 2, side);
        if (kind === 'river') continue;
        if (kind === 'park') {
          // Woods: trees on a jittered grid, clear of anything the plan stands there.
          const rows = Math.max(1, Math.floor((aHi - aLo) / MARGIN.grove));
          for (let i = 0; i < rows; i++) {
            const a = aLo + ((aHi - aLo) * (i + 0.5)) / rows;
            const len = (sB - sA) * Math.cos(a / R);
            const m = Math.max(1, Math.floor(len / MARGIN.grove));
            for (let j = 0; j < m; j++) {
              const jit = r(), jit2 = r(), keep = r();
              if (keep > (small ? 0.5 : 0.8)) continue;
              const s = sA + ((sB - sA) * (j + 0.3 + 0.4 * jit)) / m;
              const aj = a + (jit2 - 0.5) * MARGIN.grove * 0.4;
              const frame = capFrame(s, side * aj);
              if (marginKind(s, side) !== 'park' || touchesPlan(boxes, frame, side, 3, 3)) continue;
              for (const part of treeParts(7001 + seq++, small)) placed.push({ frame, part });
              solids.push({ frame, hx: 0.35, hz: 0.35, s: wrap(s), side });
              trees++;
            }
          }
          continue;
        }
        const hall = kind === 'campus';
        const widths = hall ? hallWidths(r, (sB - sA) * cosHi) : lotWidths(r, (sB - sA) * cosHi);
        let s0 = sA;
        widths.forEach(({ kind: lotKind, w }, i) => {
          const slot = { sA: s0, sB: s0 + w / cosHi, aLo, aHi };
          s0 = slot.sB;
          const depth = (aHi - aLo) * (hall ? 0.7 + r() * 0.25 : lotKind === 'rowhouse' ? 0.6 + r() * 0.18 : 0.78 + r() * 0.2);
          // Strip 0 fronts the loop (its low edge), strip 1 the city's perimeter avenue (its high edge).
          const aC = strip === 0 ? aLo + depth / 2 : aHi - depth / 2;
          const inset = 0.06 / cosHi;
          const fit = fitRect(side, (slot.sA + slot.sB) / 2, aC, w - 0.12, depth, { ...slot, sA: slot.sA + inset, sB: slot.sB - inset }, strip === 0 ? 'lo' : 'hi');
          const roll = r();
          // A lot past the end of its block's stretch (campus into street, street into park) is left out: a cross street.
          if (!fit || marginKind(fit.s, side) !== kind || touchesPlan(boxes, fit.frame, side, fit.w, fit.d)) return;
          const storeys = hall
            ? MARGIN.hall[0] + Math.floor(roll * (MARGIN.hall[1] - MARGIN.hall[0] + 1))
            : lotKind === 'rowhouse'
              ? roll < 0.15 ? 2 : roll < 0.7 ? 3 : 4
              : Math.min(MARGIN.city, 4 + Math.floor(roll * 2));
          const lot: Lot & { hall: boolean } = {
            side,
            row: -1 - strip,
            col,
            strip: strip as 0 | 1,
            kind: lotKind,
            s: wrap(fit.s),
            offset: side * fit.a,
            w: fit.w,
            d: fit.d,
            storeys,
            front: (strip === 0 ? -side : side) as 1 | -1,
            corner: i === 0 ? -1 : i === widths.length - 1 ? 1 : 0,
            slot,
            frame: fit.frame,
            seed: (90001 + seq++ * 7919) >>> 0,
            hall,
          };
          lots.push(lot);
          for (const part of hall ? hallParts(lot) : lotParts(lot, small)) placed.push({ frame: lot.frame, part });
          solids.push({ frame: lot.frame, hx: lot.w / 2, hz: lot.d / 2, s: lot.s, side });
        });
      }
    });
  }
  return { lots, placed, solids, trees };
}

/** Hall widths along a strip `length` m long: 14–24 m each, stretched to fill it. */
function hallWidths(r: () => number, length: number): { kind: Lot['kind']; w: number }[] {
  const out: { kind: Lot['kind']; w: number }[] = [];
  let sum = 0;
  while (sum < length) {
    const w = 14 + r() * 10;
    out.push({ kind: 'slab', w });
    sum += w;
  }
  const last = out[out.length - 1];
  if (out.length > 1 && sum - length > last.w / 2) (out.pop(), (sum -= last.w));
  return out.map((l) => ({ ...l, w: (l.w * length) / sum }));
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
  return { lots: p.lots.length, halls: p.lots.filter((l) => l.hall).length, trees: p.trees, instances: p.placed.length, shapes: [...new Set(p.placed.map((x) => x.part.shape))].sort() };
}

/** Is this point of the planet (a direction) inside a margin building or a park tree's trunk? For collision, like fabricBlocked. */
export function marginBlocked(p: Vec3): boolean {
  const st = toStreet(p);
  const a = Math.abs(st.offset);
  if (a < MARGIN.strips[0][0] - 1 || a > MARGIN.strips[1][1] + 1) return false;
  const side: Side = st.offset > 0 ? 1 : -1;
  const l = Math.hypot(...p) || 1;
  const at = p.map((v) => (v / l) * R) as Vec3;
  for (const s of planned(false).solids) {
    if (s.side !== side || Math.abs(sDiff(s.s, st.s)) > 20) continue;
    const v = [0, 1, 2].map((i) => at[i] - s.frame.origin[i]);
    const lx = v[0] * s.frame.x[0] + v[1] * s.frame.x[1] + v[2] * s.frame.x[2];
    const lz = v[0] * s.frame.z[0] + v[1] * s.frame.z[1] + v[2] * s.frame.z[2];
    if (Math.abs(lx) < s.hx && Math.abs(lz) < s.hz) return true;
  }
  return false;
}
