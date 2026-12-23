/*
 * The way round the words. People know the square: they take the shortest walk
 * that crosses nothing, corner to corner, the way a string would be pulled.
 */
import { type Poly, clear, grow, inside } from './ground';
import type { Point } from './view';

export type Ways = {
  /** From a to b: the corners to pass, then b. */
  find: (a: Point, b: Point) => Point[];
};

/** `walls` are the forbidden shapes; paths pass their corners at `berth` metres. */
export function ways(walls: Poly[], berth = 0.3): Ways {
  const wide = walls.map((w) => grow(w, berth));
  const slim = walls.map((w) => grow(w, berth * 0.8));
  const corners = wide.flat().filter((c) => !slim.some((w) => inside(w, c.x, c.z)));
  const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
  const n = corners.length;
  const links: { to: number; d: number }[][] = corners.map(() => []);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (!clear(slim, corners[i]!, corners[j]!)) continue;
      const d = far(corners[i]!, corners[j]!);
      links[i]!.push({ to: j, d });
      links[j]!.push({ to: i, d });
    }
  }
  return {
    find(a, b) {
      if (clear(slim, a, b)) return [b];
      const cost = new Float64Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), done = new Uint8Array(n);
      const out = corners.map((c) => (clear(slim, c, b) ? far(c, b) : Infinity));
      corners.forEach((c, i) => {
        if (clear(slim, a, c)) cost[i] = far(a, c);
      });
      let best = Infinity, last = -1;
      for (;;) {
        let k = -1;
        for (let i = 0; i < n; i++) if (!done[i] && cost[i]! < (k < 0 ? best : cost[k]!)) k = i;
        if (k < 0) break;
        done[k] = 1;
        if (cost[k]! + out[k]! < best) {
          best = cost[k]! + out[k]!;
          last = k;
        }
        for (const { to, d } of links[k]!) {
          if (cost[k]! + d < cost[to]!) {
            cost[to] = cost[k]! + d;
            from[to] = k;
          }
        }
      }
      const path = [b];
      for (let i = last; i >= 0; i = from[i]!) path.unshift(corners[i]!);
      return path;
    },
  };
}
