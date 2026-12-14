/**
 * Motion for the horizon and sky life of "Morning on Morningside", pure.
 *
 * The planet is tiny (the ground curves away ~25 m from the eye), so the
 * distant city cannot stand on the real ground. It is a backdrop that rides
 * with the camera in its own frame: x east, y the camera's local up, z
 * south. East is the planet's pole (the loop's axis, +y) laid flat onto the
 * ground plane, so the skyline stays put as the camera turns and as you
 * walk the loop: forward along the loop is always south (Midtown ahead),
 * its right is west (the Hudson, where Riverside's water lies), its left
 * east. Bearings are compass radians: 0 north, π/2 east, clockwise.
 *
 * Everything here writes into `out` objects or arrays and allocates
 * nothing, so it can run every frame.
 */

export type V3 = { x: number; y: number; z: number };

export const DEG = Math.PI / 180;
const TAU = Math.PI * 2;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** 0 → 1 → 0 over u ∈ [0, 1], easing in and out over `edge` at each end. */
export const fade = (u: number, edge: number) => smoothstep(0, edge, u) * smoothstep(0, edge, 1 - u);

// ── The horizon ──────────────────────────────────────────────────────────

/**
 * How far (radians) the horizon sits below eye level, for an eye `height`
 * metres above a sphere of `radius`: the sight line grazing the sphere.
 * At 2.5 m above a 130 m planet it is ~11°, which is why the backdrop has
 * to be dropped rather than stood at eye level.
 */
export function horizonDip(radius: number, height: number): number {
  return height > 0 ? Math.acos(radius / (radius + height)) : 0;
}

/** Distance (metres) from the eye to where the sight line grazes the sphere. */
export function horizonDistance(radius: number, height: number): number {
  return height > 0 ? Math.sqrt(height * (2 * radius + height)) : 0;
}

/** The backdrop's base sits this far (radians) below the horizon line, so it rises from beyond the curve. */
export const HORIZON = { margin: 0.45 * DEG } as const;

/** Metres below eye level for a backdrop base `distance` metres away (horizontally). */
export function baseDrop(distance: number, dip: number, margin: number = HORIZON.margin): number {
  return distance * Math.tan(dip + margin);
}

/**
 * The backdrop frame at a unit local `up`: `east` is the planet's pole
 * projected onto the tangent plane, `south` = east × up. Depends only on
 * where you stand, never on where the camera looks. Near a pole (never
 * reached: the loop runs round the equator) it falls back to +x.
 */
export function horizonFrame(up: V3, east: V3, south: V3): void {
  let px = 0, py = 1;
  if (Math.abs(up.y) > 0.98) (px = 1), (py = 0);
  const d = px * up.x + py * up.y;
  let ex = px - up.x * d, ey = py - up.y * d, ez = -up.z * d;
  const l = Math.hypot(ex, ey, ez) || 1;
  ex /= l, ey /= l, ez /= l;
  east.x = ex, east.y = ey, east.z = ez;
  south.x = ey * up.z - ez * up.y;
  south.y = ez * up.x - ex * up.z;
  south.z = ex * up.y - ey * up.x;
}

/** Unit direction at a compass bearing and elevation (radians), in the backdrop frame. */
export function bearingDir(bearing: number, elevation: number, out: V3): V3 {
  const c = Math.cos(elevation);
  out.x = Math.sin(bearing) * c;
  out.y = Math.sin(elevation);
  out.z = -Math.cos(bearing) * c;
  return out;
}

/** Compass bearing (radians, [0, 2π)) of a direction in the backdrop frame. */
export function bearingOf(v: V3): number {
  const b = Math.atan2(v.x, -v.z);
  return b < 0 ? b + TAU : b;
}

/**
 * Where sky life may fly: never above `ceiling` (radians over eye level).
 * The home page's headline sits over the hero from ~15% to ~40% of the way
 * down the frame, which in the walking camera (looking ~8° up, 47° fov) is
 * ~13–25° above eye level, so birds and the plane keep to the band between
 * the skyline's tops (a few degrees under eye level) and this ceiling.
 */
export const SKY_LIFE = { ceiling: 10 * DEG } as const;

/** Loop position s (metres, [0, LOOP)) under a planet-space point: the street plan's own s (world.ts toStreet), allocation-free. */
export function loopPosition(p: V3, radius: number): number {
  const loop = TAU * radius;
  const s = Math.atan2(p.x, p.z) * radius;
  return ((s % loop) + loop) % loop;
}

/**
 * The street layer's two variants (horizon.ts STREET): inland the river
 * side (west) has Riverside Park and Claremont's roofs in front of the
 * Hudson; on the promenade the river opens to the Palisades and the land
 * side (east) becomes Riverside Park's slope and Riverside Drive's wall.
 * This is how much of the promenade variant shows at loop position s: 1
 * inside [from, to], 0 well outside, easing over `blend` metres centred on
 * each end so the shapes sink and rise as you walk, never pop.
 */
export function promenadeWeight(s: number, from: number, to: number, loop: number, blend: number): number {
  const w = (x: number) => ((x % loop) + loop) % loop;
  const into = Math.min(w(s - from), w(to - s)); // metres inside, if inside
  const out = Math.min(w(from - s), w(s - to)); // metres outside, if outside
  const inside = w(s - from) <= w(to - from);
  return smoothstep(-blend / 2, blend / 2, inside ? into : -out);
}

// ── Timing ───────────────────────────────────────────────────────────────

/** Deterministic hash of two integers to [0, 1). */
export function hash01(a: number, b = 0): number {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Something that happens once per `period` seconds, for `duration` seconds, at a hashed moment. */
export type Schedule = { period: number; duration: number; offset: number; salt: number };
export type Occurrence = { active: boolean; cycle: number; u: number };

export const occurrenceState = (): Occurrence => ({ active: false, cycle: 0, u: 0 });

/**
 * Which window of a schedule `time` falls in: cycle c starts somewhere in
 * [c·period, (c+1)·period − duration], so windows never overlap. `u` is the
 * progress through the window (clamped to [0, 1]).
 */
export function occurrence(time: number, s: Schedule, out: Occurrence): Occurrence {
  const t = time - s.offset;
  const c = Math.floor(t / s.period);
  const start = c * s.period + hash01(c, s.salt) * (s.period - s.duration);
  const u = (t - start) / s.duration;
  out.cycle = c;
  out.active = u >= 0 && u <= 1;
  out.u = clamp01(u);
  return out;
}

// ── Birds ────────────────────────────────────────────────────────────────

export const FLOCK = {
  max: 13,
  smallMax: 8,
  schedule: { period: 34, duration: 20, offset: 4, salt: 101 },
  /** Metres from the eye. */
  distance: 70,
  /** Wingspan, metres. */
  span: 1.1,
  flapHz: 3.1,
} as const;

/** How many birds fly in a cycle's flock: 9–13 at full size, never more than `max`. */
export function flockSize(cycle: number, max: number): number {
  return Math.max(1, max - Math.floor(hash01(cycle, 12) * 5));
}

const _c0: V3 = { x: 0, y: 0, z: 0 }, _c1: V3 = { x: 0, y: 0, z: 0 };

/**
 * The flock's centre at progress u of a crossing: a lazy arc across the
 * sky, centred near `aim` (the bearing the camera faced when it began),
 * low over the skyline (2–7° above eye level, under the headline; see
 * SKY_LIFE), sweeping 60–100° of bearing.
 */
export function flockCenter(cycle: number, u: number, aim: number, out: V3): V3 {
  const dir = hash01(cycle, 2) < 0.5 ? -1 : 1;
  const sweep = (60 + 40 * hash01(cycle, 3)) * DEG;
  const b = aim + (hash01(cycle, 1) - 0.5) * 30 * DEG + dir * sweep * (u - 0.5);
  const e0 = (2 + 4 * hash01(cycle, 4)) * DEG, e1 = (2 + 4.5 * hash01(cycle, 5)) * DEG;
  const e = e0 + (e1 - e0) * u + 0.8 * DEG * Math.sin(u * TAU * 1.5 + hash01(cycle, 7) * TAU);
  const d = FLOCK.distance * (0.85 + 0.3 * hash01(cycle, 6));
  bearingDir(b, e, out);
  out.x *= d, out.y *= d, out.z *= d;
  return out;
}

/**
 * Bird i of a flock: a loose V behind the leader, each bird jittered and
 * breathing in and out of place. Writes its position and unit heading.
 */
export function flockBird(i: number, cycle: number, time: number, u: number, aim: number, pos: V3, heading: V3): void {
  flockCenter(cycle, u, aim, _c0);
  flockCenter(cycle, u + 1e-3, aim, _c1);
  let hx = _c1.x - _c0.x, hy = _c1.y - _c0.y, hz = _c1.z - _c0.z;
  const hl = Math.hypot(hx, hy, hz) || 1;
  hx /= hl, hy /= hl, hz /= hl;
  heading.x = hx, heading.y = hy, heading.z = hz;
  // Level lateral: heading × up.
  const ll = Math.hypot(hx, hz) || 1;
  const lx = -hz / ll, lz = hx / ll;
  const row = (i + 1) >> 1, side = i === 0 ? 0 : i % 2 ? 1 : -1;
  const w = 0.6 + 0.5 * hash01(i, 10), ph = TAU * hash01(i, 11);
  const back = row * 1.8 + (hash01(i, 7) - 0.5) * 0.9 + Math.sin(time * w + ph) * 0.35;
  const lat = side * row * 1.3 + (hash01(i, 8) - 0.5) * 0.9 + Math.sin(time * w * 1.3 + ph * 2) * 0.35;
  const vert = (hash01(i, 9) - 0.5) * 1.2 + Math.sin(time * w * 0.9 + ph * 3) * 0.3;
  pos.x = _c0.x - hx * back + lx * lat;
  pos.y = _c0.y - hy * back + vert;
  pos.z = _c0.z - hz * back + lz * lat;
}

/**
 * Wingtip lift in [−1, 1]: a flap at `hz`, and with `glide` > 0, stretches
 * where the wings hold still, slightly raised, as birds do between beats.
 */
export function wingBeat(time: number, hz: number, phase: number, glide: number): number {
  const flap = Math.sin(TAU * hz * time + phase);
  if (glide <= 0) return flap;
  const g = glide * smoothstep(0.3, 0.7, Math.sin((TAU * time) / (4.5 + phase) + phase * 1.7));
  return flap + (0.2 - flap) * g;
}

export const GULLS = {
  count: 2,
  schedules: [
    { period: 27, duration: 19, offset: 7, salt: 211 },
    { period: 41, duration: 23, offset: 16, salt: 223 },
  ],
  /** Over the Hudson: west, give or take. */
  bearing: 270 * DEG,
  spread: 36 * DEG,
  span: 1.8,
  flapHz: 1.3,
} as const;

/**
 * Lone gull k: wheels in a slow, wide circle over the river side, drifting
 * along the river, 0.5–4.5° above eye level, 42–62 m out.
 */
export function gullAt(k: number, cycle: number, u: number, pos: V3, heading: V3): void {
  const s = 300 + k * 17;
  const tt = u * GULLS.schedules[k % GULLS.count].duration;
  const cb = GULLS.bearing + (hash01(cycle, s) - 0.5) * GULLS.spread;
  const d = 42 + 20 * hash01(cycle, s + 1);
  const ce = (0.5 + 4 * hash01(cycle, s + 2)) * DEG;
  bearingDir(cb, ce, pos);
  const r = 6 + 6 * hash01(cycle, s + 3);
  const spin = (hash01(cycle, s + 4) < 0.5 ? -1 : 1) * (0.22 + 0.12 * hash01(cycle, s + 5));
  const drift = (hash01(cycle, s + 6) - 0.5) * 2.4;
  const w = TAU * hash01(cycle, s + 7) + spin * tt;
  pos.x = pos.x * d + Math.cos(w) * r;
  pos.y = pos.y * d + Math.sin(tt * 0.7 + k) * 0.8;
  pos.z = pos.z * d + Math.sin(w) * r + drift * tt;
  let hx = -Math.sin(w) * r * spin, hz = Math.cos(w) * r * spin + drift;
  const hy = Math.cos(tt * 0.7 + k) * 0.56;
  const l = Math.hypot(hx, hy, hz) || 1;
  hx /= l, hz /= l;
  heading.x = hx, heading.y = hy / l, heading.z = hz;
}

/**
 * A bird as two flat triangles facing the eye (the backdrop's origin): a
 * short wing root at `pos` and a tip each side, lifted by `beat` ∈ [−1, 1],
 * so it reads as the ink-sketch "v" that a real wing seen edge-on never
 * would. Writes 6 vertices (18 floats) into `out` at `offset`.
 */
export function birdGlyph(pos: V3, span: number, beat: number, out: Float32Array, offset: number): void {
  const half = span * 0.5;
  // Screen-horizontal: up × view, level.
  const ll = Math.hypot(pos.x, pos.z) || 1;
  const lx = pos.z / ll, lz = -pos.x / ll;
  const root = span * 0.08, lift = beat * half * 0.55;
  const x = pos.x, y = pos.y, z = pos.z;
  let o = offset;
  for (let side = -1; side <= 1; side += 2) {
    out[o++] = x, out[o++] = y + root, out[o++] = z;
    out[o++] = x, out[o++] = y - root * 0.6, out[o++] = z;
    out[o++] = x + lx * half * side, out[o++] = y + lift, out[o++] = z + lz * half * side;
  }
}

// ── The plane ────────────────────────────────────────────────────────────

export const PLANE = {
  schedule: { period: 80, duration: 46, offset: 14, salt: 301 },
  /** Horizontal distance of the track's nearest point, metres. */
  pass: 240,
  /** Track length, metres: ~14 m/s, so it crosses slowly. */
  length: 640,
  /** Fraction of the track the contrail trails behind. */
  trail: 0.3,
  /** Fraction of the track between the plane and where its contrail begins. */
  gap: 0.006,
  /** Plane length, metres (~1° at the pass). */
  size: 4.6,
} as const;

export type Track = { origin: V3; dir: V3 };
export const trackState = (): Track => ({ origin: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } });

/**
 * A crossing's straight, level track: its middle near `aim`, 240 m out and
 * 17–30 m up (so 4–7° above eye level at its nearest, lower toward its
 * ends: low over the skyline, under the headline), flying within 25° of
 * square on to the line of sight. `origin` is the middle; `dir` the unit heading.
 */
export function planeTrack(cycle: number, aim: number, out: Track): Track {
  const mb = aim + (hash01(cycle, 1) - 0.5) * 50 * DEG;
  const side = hash01(cycle, 2) < 0.5 ? -1 : 1;
  const tb = mb + side * (90 + (hash01(cycle, 3) - 0.5) * 50) * DEG;
  const alt = 17 + 13 * hash01(cycle, 4);
  out.origin.x = Math.sin(mb) * PLANE.pass;
  out.origin.y = alt;
  out.origin.z = -Math.cos(mb) * PLANE.pass;
  out.dir.x = Math.sin(tb);
  out.dir.y = 0;
  out.dir.z = -Math.cos(tb);
  return out;
}

/** Where on its track the plane is at progress u. */
export function planePoint(t: Track, u: number, out: V3): V3 {
  const k = (u - 0.5) * PLANE.length;
  out.x = t.origin.x + t.dir.x * k;
  out.y = t.origin.y + t.dir.y * k;
  out.z = t.origin.z + t.dir.z * k;
  return out;
}

/**
 * A face-on basis for the plane's silhouette at `pos`: `n` toward the eye,
 * `upv` screen-up, `fwd` the heading as the eye sees it.
 */
export function planeBasis(pos: V3, dir: V3, fwd: V3, upv: V3, n: V3): void {
  const pl = Math.hypot(pos.x, pos.y, pos.z) || 1;
  const vx = pos.x / pl, vy = pos.y / pl, vz = pos.z / pl;
  n.x = -vx, n.y = -vy, n.z = -vz;
  // Screen-up: world up less its part along the view.
  let ux = -vx * vy, uy = 1 - vy * vy, uz = -vz * vy;
  const ul = Math.hypot(ux, uy, uz) || 1;
  ux /= ul, uy /= ul, uz /= ul;
  upv.x = ux, upv.y = uy, upv.z = uz;
  // Heading less its parts along the view and screen-up.
  const dv = dir.x * vx + dir.y * vy + dir.z * vz;
  let fx = dir.x - vx * dv, fy = dir.y - vy * dv, fz = dir.z - vz * dv;
  const du = fx * ux + fy * uy + fz * uz;
  fx -= ux * du, fy -= uy * du, fz -= uz * du;
  const fl = Math.hypot(fx, fy, fz) || 1;
  fwd.x = fx / fl, fwd.y = fy / fl, fwd.z = fz / fl;
}

/** Contrail opacity at `age` ∈ [0, 1] along it (0 at the plane), for a plane at progress u. */
export function contrailAlpha(age: number, u: number): number {
  const born = u - PLANE.trail * age; // where on the track this bit of trail was laid
  if (born < 0) return 0;
  return 0.5 * Math.pow(1 - clamp01(age), 1.6) * smoothstep(0, 0.03, born);
}

/** Contrail width (metres) at `age`: it spreads as it ages. */
export const contrailWidth = (age: number) => 0.3 + 1.5 * age;

const _p: V3 = { x: 0, y: 0, z: 0 };

/**
 * The contrail as a ribbon of `segments` quads behind the plane, each
 * vertex pair spread across the trail as the eye sees it. Writes
 * (segments + 1) × 2 vertices into `pos` (xyz) and `rgba` (rgb + alpha;
 * alpha also scaled by `fadeAll`).
 */
export function writeContrail(
  t: Track,
  u: number,
  segments: number,
  rgb: readonly [number, number, number],
  fadeAll: number,
  pos: Float32Array,
  rgba: Float32Array,
): void {
  for (let k = 0; k <= segments; k++) {
    const age = k / segments;
    planePoint(t, Math.max(0, u - PLANE.gap - PLANE.trail * age), _p);
    // Across: heading × view.
    const pl = Math.hypot(_p.x, _p.y, _p.z) || 1;
    const vx = _p.x / pl, vy = _p.y / pl, vz = _p.z / pl;
    let ax = t.dir.y * vz - t.dir.z * vy, ay = t.dir.z * vx - t.dir.x * vz, az = t.dir.x * vy - t.dir.y * vx;
    const al = Math.hypot(ax, ay, az) || 1;
    const w = contrailWidth(age) * 0.5;
    ax = (ax / al) * w, ay = (ay / al) * w, az = (az / al) * w;
    const a = contrailAlpha(age, u) * fadeAll;
    for (let s = 0; s < 2; s++) {
      const sign = s ? 1 : -1, i = k * 2 + s;
      pos[i * 3] = _p.x + ax * sign;
      pos[i * 3 + 1] = _p.y + ay * sign;
      pos[i * 3 + 2] = _p.z + az * sign;
      rgba[i * 4] = rgb[0];
      rgba[i * 4 + 1] = rgb[1];
      rgba[i * 4 + 2] = rgb[2];
      rgba[i * 4 + 3] = a;
    }
  }
}
