import { describe, expect, it } from 'vitest';
import { NIGHT, UP, isLamp, isLit, lightPanes } from './night';

describe('the city after dark', () => {
  it('has about a third of its panes lit', () => {
    let up = 0;
    for (let i = 0; i < 9000; i++) up += +isLit(i % 30, Math.floor(i / 30) % 20, 300 + Math.floor(i / 600));
    expect(up / 9000).toBeGreaterThan(UP - 0.04);
    expect(up / 9000).toBeLessThan(UP + 0.04);
  });

  it('knows a street lamp from a window', () => {
    const scaled = (w: number, h: number, d: number) => [w, 0, 0, 0, 0, h, 0, 0, 0, 0, d, 0, 0, 0, 0, 1];
    expect(isLamp(scaled(0.3, 0.48, 0.3), 0)).toBe(true); // street.ts lampPost
    expect(isLamp(scaled(0.32, 0.48, 0.32), 0)).toBe(true); // promenade.ts lampPost
    expect(isLamp(scaled(0.9, 1.4, 0.09), 0)).toBe(false); // a window
  });

  it('lights only the glass, by where it stands, and leaves the shared colours alone', () => {
    const glass = [0.1, 0.2, 0.3], brick = [0.4, 0.2, 0.1];
    const color = Float32Array.from([...glass, ...brick, ...glass]);
    const matrix = new Float32Array(48);
    for (let i = 0; i < 3; i++) matrix.set([i * 3 + 1, 2, 5], i * 16 + 12);
    const out = lightPanes(color, matrix, glass);
    expect([...out.slice(3, 6)]).toEqual([...Float32Array.from(brick)]);
    for (const i of [0, 2]) expect([...out.slice(i * 3, i * 3 + 3)]).toEqual([...Float32Array.from(isLit(i * 3 + 1, 2, 5) ? NIGHT.lit : NIGHT.dark)]);
    expect([...color.slice(0, 3)]).toEqual([...Float32Array.from(glass)]);
  });
});
