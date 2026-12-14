import { describe, expect, it } from 'vitest';
import { ASPHALT, BEDS, G, INK, MELT, campusSpan, centred, crossBars, crossings, grazing, groundShader, hairline, hexCell, herringbone, horizonMelt, kindBoundaries, kindSpans, rep, sdRoundBox, surfaceAt, zoneKind } from './ground';
import { CAP, GREEN, POLE, ringStreet } from './fabric';
import { horizonDip } from './horizon-motion';
import { K, LOOP, R, ZONES, wrap, zoneAt } from './world';

describe('ground plan', () => {
  it('splits the loop into campus, street and river, matching the zones', () => {
    const spans = kindSpans();
    expect(spans[0].from).toBe(0);
    expect(spans[spans.length - 1].to).toBeCloseTo(LOOP);
    for (let i = 1; i < spans.length; i++) expect(spans[i].from).toBeCloseTo(spans[i - 1].to);
    for (let s = 0; s < LOOP; s += 3.7) {
      const sp = spans.find((x) => s >= x.from && s < x.to)!;
      expect(sp.kind).toBe(zoneKind(s));
    }
    expect(zoneKind(0)).toBe('campus');
    expect(zoneKind(100 * K)).toBe('street');
    expect(zoneKind(260 * K)).toBe('river');
    expect(zoneKind(400 * K)).toBe('street');
  });

  it('finds the four places the ground changes kind, none at the s = 0 seam', () => {
    const b = kindBoundaries();
    expect(b.map((x) => `${x.below}>${x.above}`)).toEqual(['campus>street', 'street>river', 'river>street', 'street>campus']);
    expect(b.some((x) => x.s < 1)).toBe(false);
    expect(b[0].s).toBeCloseTo(wrap(ZONES[1].from));
    const camp = campusSpan();
    expect(camp.from).toBeLessThan(0);
    expect(camp.to).toBeGreaterThan(0);
    expect(zoneKind(camp.from + 0.1)).toBe('campus');
    expect(zoneKind(camp.from - 0.1)).toBe('street');
    expect(zoneKind(camp.to - 0.1)).toBe('campus');
    expect(zoneKind(camp.to + 0.1)).toBe('street');
  });

  it('spaces crosswalks ~60 m apart on the streets, clear of their ends', () => {
    const xs = crossings();
    expect(xs.length).toBeGreaterThanOrEqual(4);
    for (const x of xs) {
      expect(zoneKind(x)).toBe('street');
      expect(zoneKind(x - 19)).toBe('street');
      expect(zoneKind(x + 19)).toBe('street');
    }
    const gaps = xs.slice(1).map((x, i) => x - xs[i]).filter((g) => zoneKind(xs[0]) === 'street' && g < 120);
    for (const g of gaps) {
      expect(g).toBeGreaterThan(45);
      expect(g).toBeLessThan(95);
    }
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
  it('paves College Walk with pavers, brick bands and borders, and a kerb', () => {
    expect(surfaceAt(3, 0.4)).toBe('paver');
    expect(surfaceAt(6, 0.4)).toBe('brick'); // soldier band across, every 12 m
    expect(surfaceAt(30, 6)).toBe('brick');
    expect(surfaceAt(30, -6.85)).toBe('kerb');
    expect(surfaceAt(30, 5.4)).toBe('kerb'); // granite fillet
    expect(surfaceAt(30, 20)).toBe('lawn');
    expect(surfaceAt(30, -20)).toBe('lawn');
    expect(surfaceAt(30, 45)).toBe('lawn'); // the halls behind the lawns (margin.ts) stand on lawn
    expect(surfaceAt(30, 78)).toBe('plaza'); // a paved ring at the city's edge
  });

  it('lays Morningside Park’s woods on lawn past its paving by the road, and nowhere else on the streets', () => {
    const mid = (G.park.from + G.park.to) / 2;
    expect(surfaceAt(mid, G.park.lawn + 0.5)).toBe('lawn');
    expect(surfaceAt(mid, -(G.park.lawn + 10))).toBe('lawn');
    expect(surfaceAt(mid, G.park.lawn - 0.5)).toBe('sidewalk');
    expect(surfaceAt(G.park.to + 20, 30)).toBe('sidewalk'); // Amsterdam's blocks
    expect(surfaceAt(150, 30)).toBe('sidewalk'); // Broadway's
  });

  it('paves the way from the walk to Low’s steps and to Butler, across the s = 0 seam', () => {
    expect(surfaceAt(0, 12)).toBe('paver'); // the delivery hub
    expect(surfaceAt(LOOP - 3, 12)).toBe('paver');
    expect(surfaceAt(3, 14)).toBe('paver'); // reaches the steps (~13 m out)
    expect(surfaceAt(9.8, 10)).toBe('brick'); // border
    expect(surfaceAt(12, 12)).not.toBe('paver');
    expect(surfaceAt(1, -30)).toBe('paver');
    expect(surfaceAt(5, -30)).toBe('lawn');
  });

  it('puts flower beds on lawn, clear of the paths and the campus plane trees', () => {
    // Plane trees along College Walk, as layout.ts plants them (every 14 plan-metres at ±11).
    const trees: [number, number][] = [];
    for (let s = -58; s <= 58; s += 14) for (const o of [11, -11]) trees.push([s * K, o]);
    for (const b of BEDS) {
      expect(surfaceAt(b.s, b.offset)).toBe('bed');
      expect(zoneAt(b.s)).toBe('college-walk');
      // Bed edge stays off the walk's kerb and out of the crossing/path.
      expect(Math.abs(b.offset) - b.ho).toBeGreaterThan(G.walk.half + 1);
      expect(Math.abs(b.s) - b.hs).toBeGreaterThan(G.crossing.half + 1);
      for (const [ts, to] of trees) expect(sdRoundBox(ts - b.s, to - b.offset, b.hs, b.ho, 1)).toBeGreaterThan(0.85); // tree pit half-width
    }
  });

  it('marks the streets: centre line, lane dashes, ladder crosswalks, kerb and sidewalk', () => {
    const [c0] = crossings();
    const mid = c0 + 25; // between crossings
    expect(surfaceAt(mid, 0.17)).toBe('centre-line');
    expect(surfaceAt(mid, -0.17)).toBe('centre-line');
    expect(surfaceAt(mid, 1.5)).toBe('asphalt');
    expect(surfaceAt(c0, 0)).toBe('marking'); // a ladder bar
    expect(surfaceAt(c0, 0.6)).toBe('asphalt'); // between bars
    expect(surfaceAt(c0, 0.17)).toBe('marking'); // the centre line stops; the bar runs through
    expect(surfaceAt(c0 - G.road.crossHalf - G.road.stopGap, 2)).toBe('marking'); // stop line, approach side
    expect(surfaceAt(c0 - G.road.crossHalf - G.road.stopGap, -2)).toBe('asphalt');
    expect(surfaceAt(mid, 5.7)).toBe('gutter');
    expect(surfaceAt(mid, -6.1)).toBe('kerb');
    expect(surfaceAt(mid, 10)).toBe('sidewalk');
    // Dashes on the lane line: some of it painted, most of it not.
    let painted = 0;
    for (let s = mid - 9; s < mid + 9; s += 0.25) if (surfaceAt(s, 3) === 'marking') painted++;
    expect(painted / 72).toBeGreaterThan(0.2);
    expect(painted / 72).toBeLessThan(0.5);
  });

  it('lays Riverside out from the lawn to the Hudson', () => {
    const s = 260 * K;
    expect(surfaceAt(s, -12)).toBe('lawn');
    expect(surfaceAt(s, -6)).toBe('gravel');
    expect(surfaceAt(s, -4.3)).toBe('kerb');
    expect(surfaceAt(s, 0)).toBe('promenade');
    expect(surfaceAt(s, 6.8)).toBe('kerb');
    expect(surfaceAt(s, 7.8)).toBe('wall');
    expect(surfaceAt(s, 9)).toBe('water');
    expect(surfaceAt(s, 40)).toBe('water');
    // The Hudson is 70 m wide: its far bank is the city's granite edge.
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
    // Rear yards, kerbs and lawns appear only on the caps.
    for (let o = -CAP.from + 0.01; o < CAP.from; o += 0.37) for (const s of [30, 260 * K]) expect(['yard']).not.toContain(surfaceAt(s, o));
  });

  it('keeps s continuous across College Walk', () => {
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
    expect(decl).toContain('uniform vec3 c_ink;');
    // Each kind of ground, and the city on the caps, mixes its ink in at the line opacity.
    expect(decl.match(/mix\(col, c_ink, 0\.85 \* /g)?.length).toBe(4);
    for (const k of ['campus', 'street', 'river']) expect(decl).toMatch(new RegExp(`kerbInk_${k}\\(`));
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
    const cuts = { campus: 30, street: crossings()[0] + 25, river: 260 * K } as const;
    for (const kind of ['campus', 'street', 'river'] as const) {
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
      // Every kerb face across the loop is inked: campus and streets mirror |offset|; the walk's fillet is paving, not kerb.
      const faces = changes(s, -45, 45)
        .filter((c) => c.a === 'kerb' || c.b === 'kerb')
        .map((c) => c.at)
        .filter((o) => kind !== 'campus' || Math.abs(Math.abs(o) - G.walk.fillet) > 0.1);
      const want = kind === 'river' ? lines : lines.flatMap((x) => [x, -x]);
      expect(faces.length).toBe(want.length);
      for (const o of faces) expect(Math.min(...want.map((x) => Math.abs(x - o)))).toBeLessThan(0.01);
    }
  });

  it('puts the road/sidewalk, lawn and wall-foot lines where the surface changes', () => {
    const mid = crossings()[0] + 25;
    expect([surfaceAt(mid, G.road.kerb - eps), surfaceAt(mid, G.road.sidewalk + eps)]).toEqual(['gutter', 'sidewalk']);
    expect([surfaceAt(30, G.walk.kerb - eps), surfaceAt(30, G.walk.half + eps)]).toEqual(['brick', 'lawn']);
    expect([surfaceAt(260 * K, G.river.wall - eps), surfaceAt(260 * K, G.river.wall + eps)]).toEqual(['kerb', 'wall']);
    // The paths' sides and the plaza's edge meet lawn exactly at the shapes the shader outlines.
    expect([surfaceAt(G.crossing.half - eps, 12), surfaceAt(G.crossing.half + eps, 12)]).toEqual(['brick', 'lawn']);
    expect([surfaceAt(30, G.lawnTo - eps), surfaceAt(30, G.lawnTo + eps)]).toEqual(['lawn', 'plaza']);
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
