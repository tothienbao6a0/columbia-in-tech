import { describe, expect, it } from 'vitest';
import { ASPHALT, BEDS, G, INK, MELT, SIDE_MARKS, centred, crossBars, crossings, grazing, groundShader, hairline, hexCell, herringbone, horizonMelt, kindBoundaries, kindSpans, rep, squareSpan, surfaceAt, zoneKind } from './ground';
import { CAP, GREEN, POLE, ringStreet } from './fabric';
import { PLAN } from './layout';
import { horizonDip } from './horizon-motion';
import { CROSS_AT, JUNCTIONS, K, LOOP, PIER, R, SIDE, SIDE_STREETS, SQUARE, ZONES, groundAt, latitudeAt, sdRoundBox, wrap, zoneAt } from './world';

describe('ground plan', () => {
  it('splits the loop into square, street and river, matching the zones', () => {
    const spans = kindSpans();
    expect(spans[0].from).toBe(0);
    expect(spans[spans.length - 1].to).toBeCloseTo(LOOP);
    for (let i = 1; i < spans.length; i++) expect(spans[i].from).toBeCloseTo(spans[i - 1].to);
    for (let s = 0; s < LOOP; s += 3.7) {
      const sp = spans.find((x) => s >= x.from && s < x.to)!;
      expect(sp.kind).toBe(zoneKind(s));
    }
    expect(zoneKind(0)).toBe('square');
    expect(zoneKind(100 * K)).toBe('street');
    expect(zoneKind(260 * K)).toBe('river');
    expect(zoneKind(400 * K)).toBe('street');
  });

  it('finds the four places the ground changes kind, none at the s = 0 seam', () => {
    const b = kindBoundaries();
    expect(b.map((x) => `${x.below}>${x.above}`)).toEqual(['square>street', 'street>river', 'river>street', 'street>square']);
    expect(b.some((x) => x.s < 1)).toBe(false);
    expect(b[0].s).toBeCloseTo(wrap(ZONES[1].from));
    const camp = squareSpan();
    expect(camp.from).toBeLessThan(0);
    expect(camp.to).toBeGreaterThan(0);
    expect(zoneKind(camp.from + 0.1)).toBe('square');
    expect(zoneKind(camp.from - 0.1)).toBe('street');
    expect(zoneKind(camp.to - 0.1)).toBe('square');
    expect(zoneKind(camp.to + 0.1)).toBe('street');
  });

  it('paints a crosswalk each side of every junction, on the street, clear of the side street’s corners', () => {
    const xs = crossings();
    expect(xs.length).toBe(2 * JUNCTIONS.length);
    for (const j of JUNCTIONS) expect(xs.filter((x) => Math.abs(x - j) < CROSS_AT + 1e-9)).toHaveLength(2);
    for (const x of xs) {
      expect(zoneKind(x)).toBe('street');
      const j = JUNCTIONS.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
      expect(Math.abs(x - j) - G.road.crossHalf).toBeGreaterThan(SIDE.road + SIDE.corner);
    }
    // A block between one junction's crosswalks and the next one's.
    const gaps = JUNCTIONS.slice(1).map((x, i) => x - JUNCTIONS[i]!).filter((g) => g < 120);
    expect(gaps.length).toBe(3);
    for (const g of gaps) expect(g).toBeGreaterThan(70);
  });

  it('measures distance to the nearest multiple', () => {
    expect(rep(0.2, 1)).toBeCloseTo(0.2);
    expect(rep(0.8, 1)).toBeCloseTo(0.2);
    expect(rep(-0.8, 1)).toBeCloseTo(0.2);
    expect(rep(12, 12)).toBeCloseTo(0);
  });
});

describe('tilings', () => {
  it('herringbone covers every point with exactly one brick', () => {
    // Every brick of the two families near the origin, by brute force.
    const bricks: { x: number; y: number; w: number; h: number }[] = [];
    for (let k = -30; k <= 30; k++)
      for (let j = -10; j <= 10; j++) {
        bricks.push({ x: k + 4 * j, y: k, w: 2, h: 1 }); // horizontal: (b + 4j, b)
        bricks.push({ x: k, y: k + 1 + 4 * j, w: 1, h: 2 }); // vertical: (a, a + 1 + 4j)
      }
    const inside = (b: (typeof bricks)[number], x: number, y: number) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;
    for (let x = -6.13; x < 6; x += 0.37)
      for (let y = -6.07; y < 6; y += 0.29) {
        const hits = bricks.filter((b) => inside(b, x, y));
        expect(hits.length).toBe(1);
        const got = herringbone(x, y);
        expect(got).toEqual({ x: hits[0].x, y: hits[0].y, w: hits[0].w, h: hits[0].h });
      }
  });

  it('hexagon cells are the nearest lattice centre, with the edge distance zero between neighbours', () => {
    const r = 0.25, px = 3 * r, py = Math.sqrt(3) * r;
    const centres: [number, number][] = [];
    for (let i = -6; i <= 6; i++)
      for (let j = -6; j <= 6; j++) {
        centres.push([i * px, j * py]);
        centres.push([i * px + px / 2, j * py + py / 2]);
      }
    for (let x = -1.3; x < 1.3; x += 0.071)
      for (let y = -1.3; y < 1.3; y += 0.063) {
        const near = centres.reduce((a, c) => (Math.hypot(x - c[0], y - c[1]) < Math.hypot(x - a[0], y - a[1]) ? c : a));
        const got = hexCell(x, y, r);
        expect(got.cx).toBeCloseTo(near[0]);
        expect(got.cy).toBeCloseTo(near[1]);
        expect(got.edge).toBeGreaterThanOrEqual(-1e-9);
      }
    expect(hexCell(0, 0, r).edge).toBeCloseTo((Math.sqrt(3) / 2) * r);
    // Midway between two neighbours (0,0) and (1.5r, √3r/2): on the shared edge.
    expect(hexCell(0.75 * r, (Math.sqrt(3) / 4) * r, r).edge).toBeCloseTo(0);
    expect(hexCell(0, py / 2, r).edge).toBeCloseTo(0);
  });

  it('rounded boxes are negative inside, zero on the edge', () => {
    expect(sdRoundBox(0, 0, 2, 1, 0.5)).toBeCloseTo(-1);
    expect(sdRoundBox(2, 0, 2, 1, 0.5)).toBeCloseTo(0);
    expect(sdRoundBox(3, 0, 2, 1, 0.5)).toBeCloseTo(1);
    // The corner is rounded: (2, 1) is outside by r(√2 − 1).
    expect(sdRoundBox(2, 1, 2, 1, 0.5)).toBeCloseTo(0.5 * (Math.SQRT2 - 1));
  });
});

describe('surfaceAt', () => {
  it('paves the square’s walk with pavers, brick bands and borders, and a kerb, in a park an avenue goes round', () => {
    expect(surfaceAt(3, 0.4)).toBe('paver');
    expect(surfaceAt(6, 0.4)).toBe('brick'); // soldier band across, every 12 m
    expect(surfaceAt(30, 6)).toBe('brick');
    expect(surfaceAt(30, -6.85)).toBe('kerb');
    expect(surfaceAt(30, 5.4)).toBe('kerb'); // granite fillet
    for (const side of [1, -1]) {
      expect(surfaceAt(30, side * 15)).toBe('lawn');
      expect(surfaceAt(30, side * (SQUARE.depth - 0.1))).toBe('kerb');
      expect(surfaceAt(30, side * (SQUARE.depth + 1.5))).toBe('asphalt');
      expect(surfaceAt(30, side * (SQUARE.depth + SQUARE.avenue / 2))).toBe('centre-line');
      expect(surfaceAt(30, side * (SQUARE.depth + SQUARE.avenue + 1))).toBe('sidewalk');
    }
  });

  it('lays the hilltop park on lawn past its paving by the road, and nowhere else on the streets', () => {
    const mid = (G.park.from + G.park.to) / 2;
    expect(surfaceAt(mid, -(G.park.lawn + 0.5))).toBe('lawn');
    expect(surfaceAt(mid, -(G.park.lawn + 10))).toBe('lawn');
    expect(surfaceAt(mid, -(G.park.lawn - 0.5))).toBe('sidewalk');
    expect(surfaceAt(mid, G.park.lawn + 10)).toBe('sidewalk'); // the painted ladies' side
    expect(surfaceAt(G.park.to + 20, -15)).toBe('sidewalk'); // downtown's pavement
    expect(surfaceAt(150, -15)).toBe('sidewalk'); // Broadway's
    expect(surfaceAt(150, -40)).toBe('yard'); // and behind its houses, their yards
  });

  it('paves the crossing to the Flatiron and the path to the arch, across the s = 0 seam, and on over the avenue', () => {
    expect(surfaceAt(0, 12)).toBe('paver'); // where the rounds come home
    expect(surfaceAt(LOOP - 3, 12)).toBe('paver');
    expect(surfaceAt(3, 19)).toBe('paver');
    expect(surfaceAt(9.8, 10)).toBe('brick'); // border
    expect(surfaceAt(12, 14)).not.toBe('paver');
    expect(surfaceAt(1, -15)).toBe('paver');
    expect(surfaceAt(5, -15)).toBe('lawn');
    const mid = SQUARE.depth + SQUARE.avenue / 2;
    for (const o of [mid, -mid]) expect([surfaceAt(0, o), surfaceAt(0, o + 0.6)]).toEqual(['marking', 'asphalt']);
  });

  it('leads a path out to each side street the square opens onto, and one across the Embarcadero’s lawn', () => {
    for (const x of SIDE_STREETS.filter((q) => q.from > 25)) expect([surfaceAt(x.s, x.side * 12), surfaceAt(x.s + 5, x.side * 12)]).toEqual(['paver', 'lawn']);
    const x = SIDE_STREETS.find((q) => zoneAt(q.s) === 'embarcadero')!;
    expect([surfaceAt(x.s, x.side * 14), surfaceAt(x.s + 5, x.side * 14)]).toEqual(['paver', 'lawn']);
  });

  it('puts flower beds on lawn, clear of the paths and the park’s plane trees', () => {
    const trees = PLAN.filter((p) => p.prop === 'planeTree' && zoneAt(p.s).startsWith('square'));
    expect(trees.length).toBeGreaterThan(10);
    for (const b of BEDS) {
      expect(surfaceAt(b.s, b.offset)).toBe('bed');
      expect(zoneAt(b.s)).toBe('square');
      // Bed edge stays off the walk's kerb and out of the crossing and the paths.
      expect(Math.abs(b.offset) - b.ho).toBeGreaterThan(G.walk.half + 1);
      expect(Math.abs(b.s) - b.hs).toBeGreaterThan(G.crossing.half + 1);
      expect(Math.abs(Math.abs(b.s) - G.paths.s) - b.hs).toBeGreaterThan(G.paths.half + 1);
      for (const p of trees) expect(sdRoundBox(centred(p.s) - b.s, p.offset - b.offset, b.hs, b.ho, 1)).toBeGreaterThan(0.85); // tree pit half-width
    }
  });

  it('marks the side streets: asphalt between kerbs and sidewalks, a crosswalk and a stop line at the mouth', () => {
    for (const x of SIDE_STREETS) {
      const at = (across: number, out: number) => surfaceAt(x.s + across / Math.cos(latitudeAt(x.s, x.side * (x.from + out)) / R), x.side * (x.from + out));
      expect(at(0.6, 20)).toBe('asphalt');
      for (const e of [1, -1]) {
        expect(at(e * (SIDE.road + SIDE.kerb / 2), 20)).toBe('kerb');
        expect(at(e * (SIDE.half - 0.5), 20)).toBe('sidewalk');
      }
      expect([at(0, SIDE_MARKS.cross), at(0.6, SIDE_MARKS.cross)]).toEqual(['marking', 'asphalt']);
      expect([at(2, SIDE_MARKS.stop), at(-2, SIDE_MARKS.stop)]).toEqual(['marking', 'asphalt']); // the lane that arrives there
    }
  });

  it('marks the streets: centre line, lane dashes, ladder crosswalks, kerb and sidewalk', () => {
    const c0 = crossings()[1]!;
    const mid = c0 + 25; // between crossings
    expect(surfaceAt(mid, 0.17)).toBe('centre-line');
    expect(surfaceAt(mid, -0.17)).toBe('centre-line');
    expect(surfaceAt(mid, 1.5)).toBe('asphalt');
    expect(surfaceAt(c0, 0)).toBe('marking'); // a ladder bar
    expect(surfaceAt(c0, 0.6)).toBe('asphalt'); // between bars
    expect(surfaceAt(c0, 0.17)).toBe('marking'); // the centre line stops; the bar runs through
    const c1 = crossings()[0]!;
    expect(surfaceAt(c1 - G.road.crossHalf - G.road.stopGap, 2)).toBe('marking'); // stop line, approach side
    expect(surfaceAt(c1 - G.road.crossHalf - G.road.stopGap, -2)).toBe('asphalt');
    expect(surfaceAt(JUNCTIONS[0]!, 0.17)).toBe('asphalt'); // the junction itself is bare
    expect(surfaceAt(mid, 5.7)).toBe('gutter');
    expect(surfaceAt(mid, -6.1)).toBe('kerb');
    expect(surfaceAt(mid, 10)).toBe('sidewalk');
    // Dashes on the lane line: some of it painted, most of it not.
    let painted = 0;
    for (let s = mid - 9; s < mid + 9; s += 0.25) if (surfaceAt(s, 3) === 'marking') painted++;
    expect(painted / 72).toBeGreaterThan(0.2);
    expect(painted / 72).toBeLessThan(0.5);
  });

  it('lays the Embarcadero out from downtown to the bay', () => {
    const s = 260 * K;
    expect(surfaceAt(s, G.river.downtown - 1)).toBe('sidewalk');
    expect(surfaceAt(s, -12)).toBe('lawn');
    expect(surfaceAt((PIER.from + PIER.to) / 2 * K, 20)).toBe('pier'); // the Ferry Building's
    expect(surfaceAt(s, -6)).toBe('gravel');
    expect(surfaceAt(s, -4.3)).toBe('kerb');
    expect(surfaceAt(s, 0)).toBe('promenade');
    expect(surfaceAt(s, 6.8)).toBe('kerb');
    expect(surfaceAt(s, 7.8)).toBe('wall');
    expect(surfaceAt(s, 9)).toBe('water');
    expect(surfaceAt(s, 40)).toBe('water');
    // The bay is 70 m wide: its far bank is the city's granite edge.
    expect(surfaceAt(s, CAP.from - 0.5)).toBe('water');
    expect(surfaceAt(s, CAP.from + 0.1)).toBe('kerb');
  });

  it('covers both caps in the city grid beyond the margin, whatever the loop has there', () => {
    for (const s of [30, 150 * K, 260 * K, 400 * K]) {
      for (const side of [1, -1]) {
        expect(surfaceAt(s, side * (CAP.from + 0.8))).toBe('sidewalk');
        expect(surfaceAt(s, side * (ringStreet(0).o0 + 3))).toBe('asphalt');
        expect(surfaceAt(s, side * (POLE - 1))).toBe('plaza');
      }
    }
    // Short of the caps, yards are only what the blocks close in: never by a road, never in the park or the bay.
    for (let s = 0; s < LOOP; s += 4.3)
      for (let o = -CAP.from + 0.01; o < CAP.from; o += 0.77) {
        if (surfaceAt(s, o) !== 'yard') continue;
        expect(Math.abs(o)).toBeGreaterThan(20);
        expect(groundAt(s, o)).not.toBe('water');
        for (const d of [-9, 9]) expect(['asphalt', 'marking', 'lawn', 'water']).not.toContain(surfaceAt(s, o + d));
      }
  });

  it('keeps s continuous across the square', () => {
    expect(centred(LOOP - 1)).toBeCloseTo(-1);
    expect(centred(1)).toBeCloseTo(1);
  });
});

describe('ground shader', () => {
  it('draws the cap’s grid from fabric.ts', () => {
    const { decl, body } = groundShader(['asphalt', 'kerb', 'sidewalk', 'lawn', 'lawnDeep', 'joint', 'paving', 'ink']);
    expect(decl).toContain('vec3 capCol(float s, float off, vec3 base)');
    expect(decl).toContain(`const int CAP_ROWS = ${CAP.rows};`);
    expect(decl).toContain(`const int NGREEN = ${GREEN.length};`);
    expect(decl).toContain(`float rel = a - ${(CAP.from + CAP.sidewalk).toFixed(1)};`);
    expect(body).toContain(`if (abs(off) > ${(CAP.from - 1).toFixed(1)}) col = capCol(s, off, col);`);
    // The kerb's two faces and the cap's edge are inked, as on the loop.
    expect(decl).toContain(`inkLine(d - ${CAP.kerb}, wd, ${CAP.kerb})`);
    expect(decl).toContain(`inkLine(d - ${CAP.sidewalk}, wd, ${CAP.edge})`);
  });


  it('writes every constant as a GLSL literal', () => {
    const names = ['paving', 'joint', 'lawn', 'lawnDeep', 'asphalt', 'marking', 'sidewalk', 'kerb', 'gravel', 'water', 'brick', 'centre', 'patch', 'iron', 'soil', 'flower', 'flowerAlt', 'hex', 'waterLight', 'waterDeep', 'ink', 'horizon'];
    const { decl, body, melt } = groundShader(names);
    const all = decl + body + melt;
    expect(all).not.toMatch(/undefined|NaN|Infinity/);
    for (const k of names) expect(decl).toContain(`uniform vec3 c_${k};`);
    // Every colour the shader reads is declared.
    for (const m of all.matchAll(/c_(\w+)/g)) expect(names).toContain(m[1]);
    // Integers never reach a float context bare (GLSL ES has no implicit int → float).
    for (const m of all.matchAll(/float\[\w+\]\(([^)]*)\)/g)) for (const v of m[1].split(',')) expect(v.trim()).toMatch(/^\(?-?\d+\.\d*(e-?\d+)?\)?$/);
  });

  it('declares the ink colour and draws every line with it', () => {
    const { decl } = groundShader(['ink', 'kerb']);
    expect(decl).toContain('vec3 yardCol(');
    expect(decl).toContain('uniform vec3 c_ink;');
    // Each kind of ground, the side streets and the city on the caps mix their ink in at the line opacity.
    expect(decl.match(/mix\(col, c_ink, 0\.85 \* /g)?.length).toBe(5);
    for (const k of ['square', 'street', 'river']) expect(decl).toMatch(new RegExp(`kerbInk_${k}\\(`));
    // Beds, manholes, drains, crosswalk bars and the lawn's edge are outlined too.
    for (const shape of ['inkLine(b.x,', 'inkLine(r - MR,', 'inkLine(dbx.x,', 'inkLine(bx.x,', 'inkLine(lawnEdge.x,']) expect(decl).toContain(shape);
  });
});

describe('ink lines', () => {
  const { decl } = groundShader(['ink']);
  const eps = 1e-3;
  /** A number as the shader writes it (ground.ts's float literal). */
  const glsl = (x: number) => {
    const t = x.toFixed(6).replace(/0+$/, '').replace(/\.$/, '.0');
    return x < 0 ? `(${t})` : t;
  };
  /** Offsets where the surface changes along a cut across the loop at s. */
  const changes = (s: number, from: number, to: number) => {
    const out: { at: number; a: string; b: string }[] = [];
    let prev = surfaceAt(s, from);
    for (let o = from; o <= to; o += 0.005) {
      const cur = surfaceAt(s, o);
      if (cur !== prev) out.push({ at: o, a: prev, b: cur });
      prev = cur;
    }
    return out;
  };

  it('runs along both faces of every kerb, on the band boundaries of G', () => {
    const cuts = { square: 30, street: crossings()[1]! + 25, river: 260 * K } as const;
    for (const kind of ['square', 'street', 'river'] as const) {
      const s = cuts[kind];
      const lines = INK.kerbs[kind].flatMap(([a, b]) => {
        expect(surfaceAt(s, (a + b) / 2)).toBe('kerb');
        return [a, b];
      });
      for (const x of lines) {
        expect(surfaceAt(s, x - eps)).not.toBe(surfaceAt(s, x + eps));
        // The shader draws a line exactly there.
        expect(decl).toContain(`inkLine(x - ${glsl(x)}, gWO, `);
      }
      // Every kerb face across the loop is inked: the square and the streets mirror |offset|; the walk's fillet is paving, not kerb. (The square's avenue: below.)
      const reach = kind === 'square' ? 15 : 15.5;
      const faces = changes(s, -reach, reach)
        .filter((c) => c.a === 'kerb' || c.b === 'kerb')
        .map((c) => c.at)
        .filter((o) => kind !== 'square' || Math.abs(Math.abs(o) - G.walk.fillet) > 0.1);
      const want = kind === 'river' ? lines : lines.flatMap((x) => [x, -x]);
      expect(faces.length).toBe(want.length);
      for (const o of faces) expect(Math.min(...want.map((x) => Math.abs(x - o)))).toBeLessThan(0.01);
    }
  });

  it('puts the road/sidewalk, lawn and wall-foot lines where the surface changes', () => {
    const mid = crossings()[1]! + 25;
    expect([surfaceAt(mid, G.road.kerb - eps), surfaceAt(mid, G.road.sidewalk + eps)]).toEqual(['gutter', 'sidewalk']);
    expect([surfaceAt(30, G.walk.kerb - eps), surfaceAt(30, G.walk.half + eps)]).toEqual(['brick', 'lawn']);
    expect([surfaceAt(260 * K, G.river.wall - eps), surfaceAt(260 * K, G.river.wall + eps)]).toEqual(['kerb', 'wall']);
    // The paths' sides and the avenue's edges change exactly at the shapes the shader outlines.
    expect([surfaceAt(G.crossing.half - eps, 14), surfaceAt(G.crossing.half + eps, 14)]).toEqual(['brick', 'lawn']);
    expect([surfaceAt(30, SQUARE.depth - eps), surfaceAt(30, SQUARE.depth + eps)]).toEqual(['kerb', 'asphalt']);
    expect([surfaceAt(30, SQUARE.depth + SQUARE.avenue - eps), surfaceAt(30, SQUARE.depth + SQUARE.avenue + eps)]).toEqual(['asphalt', 'kerb']);
    for (const b of BEDS) expect([surfaceAt(b.s, b.offset + b.ho - eps), surfaceAt(b.s, b.offset + b.ho + eps)]).toEqual(['bed', 'lawn']);
  });

  it('outlines every crosswalk bar on its painted edges', () => {
    const c0 = crossings()[0];
    const R = G.road;
    const bars = crossBars();
    expect(bars.length).toBe(9);
    for (const y of bars) {
      expect(surfaceAt(c0, y)).toBe('marking');
      for (const e of [y - R.barHalf, y + R.barHalf]) expect(surfaceAt(c0, e - eps)).not.toBe(surfaceAt(c0, e + eps));
      expect(surfaceAt(c0 + R.crossHalf - eps, y)).toBe('marking');
      expect(surfaceAt(c0 + R.crossHalf + eps, y)).toBe('asphalt');
    }
    // No bar beyond the outermost: the next one would reach the gutter.
    const next = bars[bars.length - 1] + R.bar;
    expect(surfaceAt(c0, next)).not.toBe('marking');
    expect(decl).toContain(`clamp(floor(off / 1.2 + 0.5), (-4.0), 4.0)`);
    expect(decl).toContain(`vec2(${R.crossHalf.toFixed(1)}, ${R.barHalf.toFixed(1)})`);
  });

  it('leaves the paving joints as tone', () => {
    // Joints are drawn with band/bandRep and joint colour only; no ink line follows a repeating joint.
    expect(decl).not.toMatch(/inkLine\(rep\(/);
    expect(decl).not.toMatch(/inkLine\([^)]*fillet/);
  });

  it('fades lines with distance, before neighbours merge', () => {
    expect(INK.near).toBeLessThan(INK.far);
    expect(decl).toContain(`smoothstep(${INK.near}, ${INK.far}, w)`);
    expect(decl).toContain('smoothstep(0.2 * P, 0.5 * P, w)');
  });
});


describe('the horizon melt', () => {
  const eye = 1.6; // the walking camera's height over the ground
  const limb = R * horizonDip(R, eye); // metres along the ground to its horizon (the dip is also the arc's angle)

  it('reaches zero grazing exactly at the horizon', () => {
    expect(grazing(limb, eye, R)).toBeCloseTo(0, 6);
    expect(grazing(0.001, eye, R)).toBeCloseTo(1, 3); // straight down
  });

  it('melts only the last metres before the horizon, fully at the limb', () => {
    const h = limb;
    expect(horizonMelt(grazing(h, eye, R))).toBeCloseTo(MELT.strength);
    expect(horizonMelt(grazing(h - 2, eye, R))).toBeGreaterThan(0.5);
    // The lion (6.4 m ahead) and the street around it keep their colour.
    expect(horizonMelt(grazing(6.4, eye, R))).toBe(0);
    expect(horizonMelt(grazing(h - 8, eye, R))).toBe(0);
    let last = 0;
    for (let d = 1; d <= h; d += 0.25) {
      const m = horizonMelt(grazing(d, eye, R));
      expect(m).toBeGreaterThanOrEqual(last);
      last = m;
    }
  });

  it('applies after the light, from the view and the surface normal', () => {
    const { decl, melt } = groundShader(['horizon']);
    expect(decl).toContain(`smoothstep(0.0, ${MELT.width}, g)`);
    expect(melt).toContain('mix(gl_FragColor.rgb, c_horizon, groundMelt(dot(normalize(vViewPosition), normalize(vNormal))))');
  });
});

describe('asphalt hairlines', () => {
  it('hold at least part of a pixel near the eye, and their true width beyond', () => {
    const w = 0.05; // a grazing footprint, metres per pixel
    expect(hairline(ASPHALT.crack, w, 3)).toBeCloseTo(ASPHALT.minPx * w);
    expect(hairline(ASPHALT.crack, w, ASPHALT.near)).toBeCloseTo(ASPHALT.minPx * w);
    expect(hairline(ASPHALT.crack, w, ASPHALT.far)).toBe(ASPHALT.crack);
    expect(hairline(ASPHALT.crack, w, 30)).toBe(ASPHALT.crack);
    // Never thinner than they really are.
    expect(hairline(ASPHALT.seam, 0.001, 2)).toBe(ASPHALT.seam);
  });

  it('draws the cracks and the cuts\' seams with them', () => {
    const { decl, body } = groundShader(['asphalt', 'patch']);
    expect(decl).toContain(`band(nC - 0.5, hairline(${ASPHALT.crack}, wC), wC)`);
    expect(decl).toContain(`band(e.x, hairline(${ASPHALT.seam}, gWS), gWS)`);
    expect(body).toContain('gEye = length(vViewPosition);');
  });
});
