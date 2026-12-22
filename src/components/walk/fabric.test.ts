import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  CAP,
  CHURCHES,
  PARKS,
  PARK_EDGE,
  PITCH,
  POLE,
  POLE_RADIUS,
  allBlocks,
  atMouth,
  blockRow,
  capCell,
  capStoreys,
  capSurfaceAt,
  columnWidth,
  createFabric,
  fabricBlocked,
  fabricInfo,
  fabricParts,
  fabricSolidAt,
  isGreen,
  lotDetail,
  lotParts,
  lotWidths,
  planFabric,
  rectOutline,
  ringStreet,
  riseOverHorizon,
  rowColumns,
  rowPhase,
  sDiff,
  type Lot,
} from './fabric';
import { INK_LAYER } from './ink';
import { buildWorld } from './layout';
import { isVehicle, mulberry32, TONES, type Part, type Tone } from './kit';
import { framePoint, partMatrix, type PropFrame } from './render';
import { LOOP, R, SIDE_STREETS, cityAt, onLoop, toStreet, type Vec3 } from './world';

const plan = planFabric({ small: false });
const smallPlan = planFabric({ small: true });

const m4 = new THREE.Matrix4();
const LOCAL: PropFrame = { origin: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
/** The eight corners of a part's box in its prop's frame, turned as it is. */
const corners = (part: Part): THREE.Vector3Tuple[] => {
  partMatrix(THREE, LOCAL, part, m4);
  return [-0.5, 0.5].flatMap((x) => [0, 1].flatMap((y) => [-0.5, 0.5].map((z) => new THREE.Vector3(x, y, z).applyMatrix4(m4).toArray())));
};

/** A ground point of a frame, as (s, signed offset). */
const at = (f: PropFrame, x: number, z: number) => toStreet(framePoint(f, [x, 0, z]));

describe('the grid on the caps', () => {
  it('runs ring streets and block rows edge to edge from the margin to the polar park', () => {
    expect(ringStreet(0).o0).toBeCloseTo(CAP.from + CAP.sidewalk);
    for (let k = 0; k < CAP.rows; k++) {
      expect(blockRow(k).o0).toBeCloseTo(ringStreet(k).o1);
      expect(blockRow(k).o1).toBeCloseTo(ringStreet(k + 1).o0);
      expect(blockRow(k).o1 - blockRow(k).o0).toBeCloseTo(CAP.depth);
    }
    expect(ringStreet(1).o0 - ringStreet(0).o0).toBeCloseTo(PITCH);
    expect(PARK_EDGE + POLE_RADIUS).toBeCloseTo(POLE);
    expect(POLE).toBeCloseTo((Math.PI / 2) * R);
    // A real park at the pole: its lawn, ring path and plaza all fit.
    expect(POLE_RADIUS - CAP.sidewalk).toBeGreaterThan(CAP.path[1] + 4);
  });

  it('has fewer blocks per row toward the pole, each a believable length', () => {
    const cols = Array.from({ length: CAP.rows }, (_, k) => rowColumns(k));
    expect(cols).toEqual([...cols].sort((a, b) => b - a));
    for (let k = 0; k < CAP.rows; k++) {
      expect(columnWidth(k) * rowColumns(k)).toBeCloseTo(LOOP);
      const r = blockRow(k);
      const mid = (r.o0 + r.o1) / 2;
      const kerbToKerb = columnWidth(k) * Math.cos(mid / R) - CAP.street;
      expect(kerbToKerb).toBeGreaterThan(30);
      expect(kerbToKerb).toBeLessThan(60);
      // Avenues are staggered: neither row to row nor cap to cap do they line up.
      expect(rowPhase(1, k)).not.toBeCloseTo(rowPhase(-1, k));
      expect(rowPhase(1, k)).toBeGreaterThanOrEqual(0);
      expect(rowPhase(1, k)).toBeLessThan(columnWidth(k));
    }
  });

  it('has the parks and churches on real blocks, none on the same block', () => {
    const keys = [...PARKS, ...CHURCHES].map((b) => `${b.side}:${b.row}:${b.col}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const b of [...PARKS, ...CHURCHES]) expect(b.col).toBeLessThan(rowColumns(b.row));
  });

  it('leaves the loop and its margin to the street plan', () => {
    for (const s of [0, 100, 300, 600]) {
      for (const o of [0, 40, -72, 79.9, -79.9]) {
        expect(capCell(s, o).zone).toBe('loop');
        expect(capSurfaceAt(s, o)).toBeNull();
      }
    }
  });

  it('paints the perimeter, ring streets, avenues, sidewalks, yards and the polar park', () => {
    const s = 123;
    expect(capSurfaceAt(s, CAP.from + 0.1)).toBe('kerb'); // the granite edge
    expect(capSurfaceAt(s, CAP.from + 0.8)).toBe('sidewalk');
    expect(capSurfaceAt(s, -(CAP.from + 0.8))).toBe('sidewalk');
    expect(capSurfaceAt(s, CAP.from + CAP.sidewalk - 0.1)).toBe('kerb');
    expect(capSurfaceAt(s, ringStreet(0).o0 + 3)).toBe('asphalt');
    expect(capSurfaceAt(s, ringStreet(2).o0 + 3)).toBe('asphalt');
    expect(capSurfaceAt(s, POLE - 0.5)).toBe('plaza');
    expect(capSurfaceAt(s, POLE - (CAP.path[0] + CAP.path[1]) / 2)).toBe('plaza');
    expect(capSurfaceAt(s, POLE - 7)).toBe('lawn');
    expect(capSurfaceAt(s, PARK_EDGE + 0.1)).toBe('kerb');
    expect(capSurfaceAt(s, PARK_EDGE + 1)).toBe('sidewalk');
    // Across a block row at its avenue, and through its middle.
    for (const side of [1, -1] as const) {
      const k = 1;
      const r = blockRow(k);
      const mid = (r.o0 + r.o1) / 2;
      const ave = rowPhase(side, k) + 2 * columnWidth(k);
      expect(capSurfaceAt(ave, side * mid)).toBe('asphalt');
      const inner = ave + columnWidth(k) / 2;
      const b = capCell(inner, side * mid);
      expect(b.zone).toBe('block');
      expect(capSurfaceAt(inner, side * mid)).toBe(b.zone === 'block' && isGreen(b) ? 'lawn' : 'yard');
      expect(capSurfaceAt(inner, side * (r.o0 + 0.1))).toBe('kerb');
      expect(capSurfaceAt(inner, side * (r.o0 + 1))).toBe('sidewalk');
      // The avenue's sidewalk is constant in metres, so wider in s toward the pole.
      const sw = (CAP.street / 2 + 1) / Math.cos(mid / R);
      expect(capSurfaceAt(ave + sw, side * mid)).toBe('sidewalk');
    }
  });

  it('paints the green blocks as lawn and the rest as rear yards', () => {
    for (const b of allBlocks()) {
      const r = blockRow(b.row);
      const s = rowPhase(b.side, b.row) + (b.col + 0.5) * columnWidth(b.row);
      const cell = capCell(s, b.side * ((r.o0 + r.o1) / 2));
      expect(cell).toMatchObject({ zone: 'block', side: b.side, row: b.row, col: b.col });
      expect(capSurfaceAt(s, b.side * ((r.o0 + r.o1) / 2))).toBe(isGreen(b) ? 'lawn' : 'yard');
    }
  });
});

describe('lots', () => {
  it('fills a strip exactly with rowhouse runs and slabs', () => {
    for (let seed = 1; seed < 40; seed++) {
      const len = 15 + seed * 1.3;
      const ws = lotWidths(mulberry32(seed), len);
      expect(ws.reduce((t, l) => t + l.w, 0)).toBeCloseTo(len);
      for (const l of ws) expect(l.w).toBeGreaterThan(l.kind === 'rowhouse' ? 3.5 : 7);
    }
  });

  it('is deterministic', () => {
    const again = planFabric({ small: false });
    expect(again.lots.length).toBe(plan.lots.length);
    expect(again.placed.length).toBe(plan.placed.length);
    expect(again.lots.map((l) => [l.s, l.offset, l.w, l.d, l.storeys])).toEqual(plan.lots.map((l) => [l.s, l.offset, l.w, l.d, l.storeys]));
    // Small and full stand the same buildings in the same places; only the detail differs.
    expect(smallPlan.lots.map((l) => [l.s, l.offset, l.w, l.d, l.storeys])).toEqual(plan.lots.map((l) => [l.s, l.offset, l.w, l.d, l.storeys]));
  });

  it('builds every block that is not a park or a church', () => {
    for (const b of allBlocks()) {
      const n = plan.lots.filter((l) => l.side === b.side && l.row === b.row && l.col === b.col).length;
      if (isGreen(b)) expect(n).toBe(0);
      else expect(n).toBeGreaterThanOrEqual(4);
    }
  });

  it('stands every building inside its own slot and its block’s interior, never on a street or sidewalk', () => {
    for (const lot of plan.lots) {
      for (const p of rectOutline(lot.frame, lot.side, lot.w, lot.d)) {
        expect(sDiff(p.s, lot.slot.sA)).toBeGreaterThan(-1e-6);
        expect(sDiff(lot.slot.sB, p.s)).toBeGreaterThan(-1e-6);
        expect(p.a).toBeGreaterThan(lot.slot.aLo - 1e-6);
        expect(p.a).toBeLessThan(lot.slot.aHi + 1e-6);
        const c = capCell(p.s, lot.side * p.a);
        expect(c).toMatchObject({ zone: 'block', side: lot.side, row: lot.row, col: lot.col });
        if (c.zone === 'block') expect(c.d).toBeGreaterThan(CAP.sidewalk - 1e-6);
      }
    }
  });

  it('never overlaps another building', () => {
    const byBlock = new Map<string, Lot[]>();
    for (const l of plan.lots) byBlock.set(`${l.side}:${l.row}:${l.col}`, [...(byBlock.get(`${l.side}:${l.row}:${l.col}`) ?? []), l]);
    const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    let checked = 0;
    for (const lots of byBlock.values()) {
      for (const a of lots) {
        // Sample a's footprint; no sample may fall inside any other lot of the block.
        for (let i = 0; i <= 6; i++) {
          for (let j = 0; j <= 6; j++) {
            const p = framePoint(a.frame, [(i / 6 - 0.5) * a.w * 0.999, 0, (j / 6 - 0.5) * a.d * 0.999]);
            const l = Math.hypot(...p);
            const q = p.map((v) => (v / l) * R);
            for (const b of lots) {
              if (b === a) continue;
              const v = q.map((x, k) => x - b.frame.origin[k]);
              expect(Math.abs(dot(v, b.frame.x)) < b.w / 2 && Math.abs(dot(v, b.frame.z)) < b.d / 2).toBe(false);
              checked++;
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(10000);
  });

  it('keeps every building, tree and monument beyond the margin, clear of everything the street plan stands', () => {
    // The street plan's farthest reach: every part's base plus half its width.
    let reach = 0;
    for (const { frame, part } of buildWorld()) {
      const k = frame.bent ? 1 : (frame.scale ?? 1);
      const st = toStreet(framePoint(frame, part.at));
      reach = Math.max(reach, Math.abs(st.offset) + (Math.max(part.size[0], part.size[2]) / 2) * k);
    }
    expect(reach).toBeLessThanOrEqual(ringStreet(0).o0); // the side streets' last trees may lean over the avenue's sidewalk
    // Every lot's parts, stoops and awnings included, stay on their own side of the perimeter avenue's kerb.
    let nearest = Infinity;
    for (const l of plan.lots) for (const c of lotParts(l, false).flatMap(corners)) nearest = Math.min(nearest, Math.abs(at(l.frame, c[0], c[2]).offset));
    expect(nearest).toBeGreaterThan(CAP.from + CAP.sidewalk + CAP.street);
  });

  it('keeps the parks’ and churchyards’ trees off the buildings, and the churches inside their blocks', () => {
    const parks = plan.solids.filter((s) => s.key !== 'perimeter');
    const trunks = parks.filter((s) => s.hx === 0.35);
    const big = parks.filter((s) => s.hx !== 0.35);
    expect(trunks.length).toBe(plan.trees);
    for (const t of trunks) {
      for (const b of big) {
        if (b.key !== t.key) continue;
        const v = t.frame.origin.map((x, k) => x - b.frame.origin[k]);
        const lx = v[0] * b.frame.x[0] + v[1] * b.frame.x[1] + v[2] * b.frame.x[2];
        const lz = v[0] * b.frame.z[0] + v[1] * b.frame.z[1] + v[2] * b.frame.z[2];
        expect(Math.abs(lx) > b.hx + 0.5 || Math.abs(lz) > b.hz + 0.5).toBe(true);
      }
    }
    for (const c of CHURCHES) expect(c.row).toBeGreaterThanOrEqual(1);
    for (const c of CHURCHES) {
      const s = plan.solids.find((x) => x.key === `${c.side}:${c.row}:${c.col}` && x.hx !== 0.35);
      expect(s).toBeDefined();
      for (const p of rectOutline(s!.frame, c.side, s!.hx * 2, s!.hz * 2)) {
        const cell = capCell(p.s, c.side * p.a);
        expect(cell).toMatchObject({ zone: 'block', ...c });
      }
    }
  });
});

describe('buildings', () => {
  const dressed = plan.lots.map((lot) => ({ lot, parts: lotParts(lot, false) }));

  it('leaves no plain box: every one has windows front and back, a base, floors and something on its roof', () => {
    for (const { lot, parts } of dressed) {
      const h = lot.storeys * CAP.storey, name = `${lot.side}:${lot.row}:${lot.col} ${cityAt(lot.s)} ${lot.kind}`;
      expect(parts.length, name).toBeGreaterThanOrEqual(lotDetail(lot, false) === 'street' ? 24 : 9);
      const reach = (z: 1 | -1) => parts.some((p) => p.tone === 'glass' && corners(p).some((c) => c[2] * z > lot.d / 2 - 0.01));
      expect(reach(1) && reach(-1), `${name}: windows`).toBe(true);
      expect(parts.some((p) => Math.max(...corners(p).map((c) => c[1])) > h + 0.6), `${name}: roof`).toBe(true);
    }
  });

  it('puts its doors, stoops and awnings on the street side, and never over the kerb', () => {
    for (const { lot, parts } of dressed) {
      if (lotDetail(lot, false) !== 'street') continue;
      const out = (z: number) => Math.max(...parts.filter((p) => p.at[1] < 3).flatMap(corners).map((c) => c[2] * z)) - lot.d / 2;
      expect(out(lot.front)).toBeGreaterThan(0.5);
      expect(out(lot.front)).toBeLessThan(CAP.sidewalk);
      expect(out(-lot.front)).toBeLessThan(0.5);
    }
  });

  it('keeps off its neighbours: a party wall carries nothing past the gap between two lots', () => {
    for (const { lot, parts } of dressed) {
      // Up to where the neighbour stops hiding it; windows higher up look out over the roof.
      for (const side of [-1, 1]) {
        if (side === lot.corner) continue;
        const low = Math.min(...lot.cover![side < 0 ? 0 : 1]);
        for (const p of parts) if (p.at[1] < low - 1) for (const c of corners(p)) expect(c[0] * side).toBeLessThan(lot.w / 2 + CAP.gap / 2 + 1e-6);
      }
    }
  });

  it('builds two cities: gables, bays and paint in one, tanks and brick in the other', () => {
    const share = (city: string, test: (parts: Part[]) => boolean) => {
      const of = dressed.filter((d) => cityAt(d.lot.s) === city);
      return of.filter((d) => test(d.parts)).length / of.length;
    };
    const tank = (parts: Part[]) => parts.some((p) => p.shape === 'cylinder' && p.tone === 'bark');
    const gabled = (parts: Part[]) => parts.filter((p) => p.shape === 'wedge' && p.tone !== 'glass').length >= 4;
    const masonry = (parts: Part[]) => parts[0]!.tone === 'brick' || parts[0]!.tone === 'brownstone';
    expect(share('new-york', tank)).toBeGreaterThan(0.12);
    expect(share('new-york', masonry)).toBeGreaterThan(0.5);
    expect(share('new-york', gabled)).toBe(0);
    expect(share('san-francisco', gabled)).toBeGreaterThan(0.3);
    expect(share('san-francisco', tank)).toBe(0);
    expect(share('san-francisco', masonry)).toBe(0);
  });
});

describe('the perimeter avenue', () => {
  const dress = plan.solids.filter((s) => s.key === 'perimeter');

  it('has trees, lamps and cars down both sides, none in the mouth of a street', () => {
    expect(dress.length).toBeGreaterThan(80);
    for (const s of dress) {
      const st = toStreet(s.frame.origin), a = Math.abs(st.offset), side = st.offset > 0 ? 1 : -1;
      expect(a).toBeGreaterThan(CAP.from);
      expect(a).toBeLessThan(blockRow(0).o0 + CAP.sidewalk);
      expect(atMouth(side, st.s, a < ringStreet(0).o0 + 3.5, 1)).toBe(false);
    }
  });

  it('leaves the middle of the avenue and every side street’s way onto it open', () => {
    const mid = (ringStreet(0).o0 + ringStreet(0).o1) / 2;
    for (let s = 0; s < LOOP; s += 0.5) for (const side of [1, -1]) for (const o of [-1.3, 0, 1.3]) expect(fabricSolidAt(onLoop(s, side * (mid + o)).dir)).toBe(false);
    for (const x of SIDE_STREETS) for (let a = CAP.from; a < mid; a += 0.25) for (const ds of [-4, 0, 4]) expect(fabricSolidAt(onLoop(x.s + ds, x.side * a).dir)).toBe(false);
  });
});

describe('heights', () => {
  it('rises from 4 storeys by the street to 13 toward the pole in New York, 6 in San Francisco', () => {
    expect(capStoreys(CAP.from)).toBe(4);
    expect(capStoreys(POLE)).toBe(13);
    expect(capStoreys(POLE, 'san-francisco')).toBe(6);
    for (const city of ['new-york', 'san-francisco'] as const) for (let a = CAP.from; a < POLE; a += 1) expect(capStoreys(a + 1, city)).toBeGreaterThanOrEqual(capStoreys(a, city));
    for (const l of plan.lots) {
      expect(l.storeys).toBeGreaterThanOrEqual(2);
      expect(l.storeys).toBeLessThanOrEqual(capStoreys(Math.abs(l.offset), cityAt(l.s)));
    }
    // The first row stays low; there are tall slabs further in.
    const first = plan.lots.filter((l) => l.row === 0 && l.strip === 0);
    expect(Math.max(...first.map((l) => l.storeys))).toBeLessThanOrEqual(4);
    expect(Math.max(...plan.lots.map((l) => l.storeys))).toBe(13);
    expect(new Set(plan.lots.map((l) => l.storeys)).size).toBeGreaterThanOrEqual(6);
  });

  it('measures what rises over the curve', () => {
    expect(riseOverHorizon(5, 3, 1.6)).toBe(3); // nearer than the horizon: all of it
    expect(riseOverHorizon(200, 30, 1.6)).toBeLessThan(0);
    expect(riseOverHorizon(60, 10, 3.5)).toBeGreaterThan(riseOverHorizon(70, 10, 3.5));
  });

  it('sinks below the street’s horizon: from the main street only rooftops clear the curve', () => {
    // The camera rides ~3.5 m up, within 10 m of the loop.
    let worst = -Infinity;
    for (const { frame, part } of fabricParts({ small: false })) {
      const top = part.at[1] + part.size[1];
      const a = Math.abs(at(frame, part.at[0], part.at[2]).offset) - Math.max(part.size[0], part.size[2]) / 2;
      worst = Math.max(worst, riseOverHorizon(a - 10, top, 3.5));
    }
    expect(worst).toBeGreaterThan(0); // a backdrop: a water tank, a tower's crown
    expect(worst).toBeLessThan(10);
  });
});

describe('budget', () => {
  it('stays within 13,000 instances and seven draws (fewer on small screens)', () => {
    const full = fabricInfo({ small: false });
    const small = fabricInfo({ small: true });
    expect(full.instances).toBeLessThanOrEqual(13_000); // ~2,000 of them dress the ends no neighbour hides (masses.test.ts)
    expect(small.instances).toBeLessThan(full.instances * 0.85);
    // The cars are the streets' own shapes, already drawn there: they add instances, no draws.
    for (const i of [full, small]) expect(i.shapes.filter((s) => !isVehicle(s)).length).toBeLessThanOrEqual(7);
    expect(full.lots).toBeGreaterThan(300);
    expect(full.trees).toBeGreaterThan(40);
    expect(full.instances).toBe(plan.placed.length);
  });

  it('uses the kit’s tones and positive sizes only', () => {
    for (const { part } of plan.placed) {
      expect(TONES).toContain(part.tone);
      for (const v of part.size) expect(v).toBeGreaterThan(0);
    }
  });

  it('builds instanced meshes on the ink layer: one a shape, a coarser second for the round ones', () => {
    const hex = (h: string) => new THREE.Color(h);
    const tones = Object.fromEntries(TONES.map((t) => [t, hex('#888888')])) as Record<Tone, THREE.Color>;
    const ramp = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    const fabric = createFabric(THREE, tones, ramp, { small: false });
    const meshes = fabric.group.children as THREE.InstancedMesh[];
    expect(meshes.length).toBeGreaterThanOrEqual(fabric.info.drawCalls);
    expect(meshes.length).toBeLessThan(fabric.info.drawCalls * 2);
    expect(meshes.reduce((t, m) => t + m.count, 0)).toBe(fabric.info.instances);
    const ink = new THREE.Layers();
    ink.set(INK_LAYER);
    for (const m of meshes) expect(m.layers.test(ink)).toBe(true);
    expect(new Set(meshes.map((m) => m.material)).size).toBe(2); // the parts' and the vehicles'
    fabric.dispose();
  });
});

describe('collision', () => {
  it('blocks inside buildings and trunks, never on the streets, the sidewalks or the loop', () => {
    for (const l of plan.lots.slice(0, 80)) expect(fabricBlocked(onLoop(l.s, l.offset).dir)).toBe(true);
    for (const s of [0, 50, 200, 400, 700]) {
      expect(fabricBlocked(onLoop(s, 0).dir)).toBe(false);
      expect(fabricBlocked(onLoop(s, 60).dir)).toBe(false);
      expect(fabricBlocked(onLoop(s, ringStreet(1).o0 + 3).dir)).toBe(false);
      expect(fabricBlocked(onLoop(s, -(ringStreet(2).o0 + 3)).dir)).toBe(false);
    }
    const pole: Vec3 = [0, -1, 0];
    expect(fabricBlocked(pole)).toBe(true); // the fountain
  });

  it('answers as a scan of every solid would, wherever it is asked', () => {
    const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const scan = (p: Vec3) =>
      plan.solids.some((s) => {
        const v = p.map((x, i) => x * R - s.frame.origin[i]!);
        return dot(p, s.frame.y) > 0.5 && Math.abs(dot(v, s.frame.x)) < s.hx && Math.abs(dot(v, s.frame.z)) < s.hz;
      });
    const r = mulberry32(5);
    let hits = 0;
    for (let i = 0; i < 6000; i++) {
      const p = onLoop(r() * LOOP, (r() < 0.5 ? -1 : 1) * (CAP.from - 2 + r() * (POLE - CAP.from))).dir;
      const solid = fabricSolidAt(p);
      if (solid !== scan(p)) expect.fail(`(${toStreet(p).s.toFixed(2)}, ${toStreet(p).offset.toFixed(2)}): ${solid}`);
      if (solid) hits++;
    }
    expect(hits).toBeGreaterThan(1500);
    // Each lot's middle and just inside its corners; each car, lamp and trunk.
    for (const s of plan.solids) for (const k of [0, 0.95]) {
      const q = framePoint(s.frame, [s.hx * k, 0, s.hz * k]), l = Math.hypot(...q);
      expect(fabricSolidAt([q[0] / l, q[1] / l, q[2] / l])).toBe(true);
    }
  });
});

describe('the avenue’s trees', () => {
  it('are pruned up: the avenue is walked and looked along under them', () => {
    const street = plan.placed.filter((q) => q.frame.tree && Math.abs(Math.abs(toStreet(q.frame.origin).offset) - CAP.from - 0.85) < 0.05);
    const leaves = street.filter((q) => q.part.shape === 'sphere');
    expect(leaves.length).toBeGreaterThan(40);
    for (const { part } of leaves) expect(part.at[1]).toBeGreaterThan(2.8);
    for (const { part } of leaves.filter((q) => q.part.at[1] < 4.5)) expect(part.size[0] / 2).toBeLessThan(2.1); // not over the middle of the road
  });
});
