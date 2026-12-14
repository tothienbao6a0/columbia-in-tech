import { describe, expect, it } from 'vitest';
import {
  arcPath,
  distanceKm,
  dotsPath,
  isLand,
  landGrid,
  nearestAnchor,
  project,
  wrapSegments,
} from './geo';
import { cities } from '../data/site';

const anchors = cities.filter((c) => c.anchor);
const city = (name: string) => {
  const c = cities.find((x) => x.name === name);
  if (!c) throw new Error(name);
  return c;
};

describe('project', () => {
  it('maps the bounds to the box corners', () => {
    const b = { north: 80, south: -58 };
    expect(project(80, -180, 360, 138, b)).toEqual({ x: 0, y: 0 });
    expect(project(-58, 180, 360, 138, b)).toEqual({ x: 360, y: 138 });
  });

  it('is linear in both axes', () => {
    const p = project(0, 0, 1000, 500, { north: 90, south: -90 });
    expect(p).toEqual({ x: 500, y: 250 });
  });

  it('puts New York east of San Francisco and roughly level with it', () => {
    const ny = project(40.71, -74.01, 1000, 400);
    const sf = project(37.77, -122.42, 1000, 400);
    expect(ny.x).toBeGreaterThan(sf.x);
    expect(Math.abs(ny.y - sf.y)).toBeLessThan(15);
  });
});

describe('distanceKm', () => {
  it('matches the known New York to London distance', () => {
    expect(distanceKm(city('New York'), city('London'))).toBeCloseTo(5570, -2);
  });

  it('is zero to itself and symmetric', () => {
    const ny = city('New York');
    const sf = city('San Francisco');
    expect(distanceKm(ny, ny)).toBe(0);
    expect(distanceKm(ny, sf)).toBeCloseTo(distanceKm(sf, ny), 6);
  });
});

describe('nearestAnchor', () => {
  it.each([
    ['Boston', 'New York'],
    ['Washington, D.C.', 'New York'],
    ['London', 'New York'],
    ['Tel Aviv', 'New York'],
    ['Seattle', 'San Francisco'],
    ['Los Angeles', 'San Francisco'],
    ['Seoul', 'San Francisco'],
    ['Singapore', 'San Francisco'],
  ])('%s goes to %s', (from, to) => {
    expect(nearestAnchor(city(from), anchors).name).toBe(to);
  });

  it('uses great-circle distance, not flat lon/lat distance', () => {
    // On the flat map Hong Kong is 188 degrees of longitude from New York and
    // 236 from San Francisco, so a naive distance picks New York. Across the
    // Pacific, San Francisco is about 1,900 km closer.
    expect(nearestAnchor(city('Hong Kong'), anchors).name).toBe('San Francisco');
  });

  it('throws without anchors', () => {
    expect(() => nearestAnchor(city('Boston'), [])).toThrow();
  });
});

describe('arcPath', () => {
  it('returns a quadratic path between the endpoints', () => {
    expect(arcPath({ x: 0, y: 100 }, { x: 100, y: 100 })).toBe('M0 100Q50 78 100 100');
  });

  it('bows upward whichever way it is drawn', () => {
    const forward = arcPath({ x: 0, y: 100 }, { x: 100, y: 100 });
    const back = arcPath({ x: 100, y: 100 }, { x: 0, y: 100 });
    const cy = (d: string) => Number(d.split('Q')[1].split(' ')[1]);
    expect(cy(forward)).toBeLessThan(100);
    expect(cy(back)).toBeLessThan(100);
  });

  it('degrades to a move for coincident points', () => {
    expect(arcPath({ x: 3, y: 4 }, { x: 3, y: 4 })).toBe('M3 4');
  });
});

describe('wrapSegments', () => {
  it('keeps short hops as one segment', () => {
    expect(wrapSegments({ x: 10, y: 0 }, { x: 60, y: 0 }, 100)).toHaveLength(1);
  });

  it('splits a hop across the antimeridian into two that leave the frame', () => {
    const [first, second] = wrapSegments({ x: 90, y: 5 }, { x: 15, y: 8 }, 100);
    expect(first).toEqual([{ x: 90, y: 5 }, { x: 115, y: 8 }]);
    expect(second).toEqual([{ x: -10, y: 5 }, { x: 15, y: 8 }]);
  });
});

describe('land mask', () => {
  it.each([
    ['Kansas', 38.5, -98],
    ['Brazil', -10, -55],
    ['Sahara', 23, 10],
    ['Siberia', 62, 100],
    ['Australia', -25, 134],
    ['India', 22, 78],
    ['Moscow', 55.75, 37.6],
  ])('%s is land', (_, lat, lon) => {
    expect(isLand(lat, lon)).toBe(true);
  });

  it.each([
    ['mid-Atlantic', 30, -40],
    ['mid-Pacific', 0, -150],
    ['Indian Ocean', -20, 80],
    ['Mediterranean', 35, 18],
    ['Caspian', 42, 51],
    ['Black Sea', 43, 34],
    ['Hudson Bay', 60, -86],
  ])('%s is water', (_, lat, lon) => {
    expect(isLand(lat, lon)).toBe(false);
  });

  it('builds a grid with a plausible land share', () => {
    const { cols, rows, dots } = landGrid(2.5);
    expect(cols).toBe(144);
    expect(rows).toBe(55);
    const share = dots.length / (cols * rows);
    expect(share).toBeGreaterThan(0.2);
    expect(share).toBeLessThan(0.45);
  });

  it('projects a dot centre onto the dot it draws', () => {
    // 138 degrees is 55.2 steps of 2.5; the grid keeps 55 rows. Projecting
    // with the requested bounds instead of the covered ones put southern
    // markers up to 1.2 units (a fifth of a dot) off the land grid.
    const step = 2.5;
    const spacing = 6;
    const grid = landGrid(step);
    const W = grid.cols * spacing;
    const H = grid.rows * spacing;
    const row = grid.rows - 1;
    const lat = grid.bounds.north - (row + 0.5) * step;
    const p = project(lat, 0, W, H, grid.bounds);
    expect(p.y).toBeCloseTo(row * spacing + spacing / 2, 6);
  });

  it('encodes dots as zero-length segments', () => {
    expect(dotsPath([{ col: 0, row: 0 }, { col: 2, row: 1 }], 6)).toBe('M3 3h0M15 9h0');
  });
});
