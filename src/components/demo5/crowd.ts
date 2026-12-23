/*
 * The crowd. Each walker looks ahead and picks the heading that gets him where
 * he is going with the least detour past everyone he would meet (after
 * Moussaid, Helbing and Theraulaz, "How simple rules determine pedestrian
 * behavior", PNAS 2011); a last gentle push keeps bodies apart and off the
 * words. Pure and seeded: the same steps give the same square.
 */
import { type Poly, away, inside, pushOut, reach } from './ground';
import { PAST, type Square, type Spot } from './plan';
import { type Random, depth, random } from './random';
import { type Ways, ways } from './routes';
import type { Point } from './view';

export const STEP = 1 / 30;
/** Half the room a body takes. */
export const BODY = 0.25;
const SIGHT = 7, REACTION = 0.55, LOOKS = 19, SPREAD = 1.9, THINK = 3;
const CELL = 2;
/** How long somebody waves, and how long the arm takes to go up or down. */
const WAVE = 3, RAISE = 0.4;

/** What a person is doing now. */
export type Doing = 'walk' | 'stand' | 'stop' | 'meet';

export type Person = {
  id: number;
  /** Who they are to look at: this stays when the page changes and `id` does not. */
  look: number;
  /** One of the people out in the square, walking or stopped, not of those who have gathered. */
  street: boolean;
  /** The one in a street who goes by wheelchair. */
  wheels: boolean;
  x: number; z: number; heading: number; speed: number;
  /** As they were one step ago, to draw between steps. */
  px: number; pz: number; ph: number; pw: number; pa: number;
  /** Metres walked so far, as steps: the feet follow this and nothing else. */
  walked: number;
  /** How much of a full stride they are taking, 0 standing to 1 walking out. */
  stride: number;
  pace: number;
  /** Heading they have chosen, and how fast they mean to go. */
  want: number; go: number;
  doing: Doing;
  talk: boolean;
  /** Where in the square they belong. */
  stream: number;
  home: Spot | null;
  /** The way still to go, in corners. */
  way: Point[];
  /** Walking with somebody: who, and which side of them. */
  with: Person | null; side: number; back: number; followers: number;
  /** Seconds they have been held up. */
  held: number;
  /** Seconds since they stopped to wave; -1 when nobody has called. */
  hailed: number;
  /** Until when they stand talking, and where, facing which way. */
  until: number; to: Spot | null;
  awake: boolean;
};

export type Visitor = { x: number; z: number; /** metres of room to give; 0 when gone */ room: number };

const TAU = Math.PI * 2;
export const turn = (from: number, to: number) => {
  const d = (((to - from) % TAU) + TAU * 1.5) % TAU;
  return d - Math.PI;
};
/** A full stride shortens as the walk slows, and the feet follow: cadence goes with the root of the speed. */
export const strideAt = (speed: number) => Math.min(1, Math.sqrt(Math.max(0, speed) / 1.15));

/** How far up the waving arm is, from 0 to 1. */
export const waveAt = (since: number) => {
  const k = Math.min(1, Math.max(0, Math.min(since, WAVE - since) / RAISE));
  return k * k * (3 - 2 * k);
};

/**
 * Make way without piling up: everyone moves straight back just enough that
 * the ground they leave is the ground the visitor takes (r' = sqrt(r^2 + R^2)).
 */
export function yieldTo(p: Point, v: Visitor): Point {
  if (v.room <= 0) return p;
  const dx = p.x - v.x, dz = p.z - v.z, r = Math.hypot(dx, dz);
  const reachOf = v.room * 3.4;
  if (r >= reachOf) return p;
  const fade = 1 - (r / reachOf) ** 2;
  const to = r + (Math.sqrt(r * r + v.room * v.room) - r) * fade;
  const ux = r > 1e-3 ? dx / r : 1, uz = r > 1e-3 ? dz / r : 0;
  return { x: v.x + ux * to, z: v.z + uz * to };
}

export class Crowd {
  people: Person[] = [];
  time = 0;
  visitor: Visitor = { x: 0, z: 0, room: 0 };
  square: Square;
  private rnd: Random;
  private ways: Ways[] = [];
  private walls: Poly[][] = [];
  private grid = new Map<number, Person[]>();
  private awake: Person[] = [];
  private tick = 0;
  private looks = 0;
  private wide = 0;
  /** How many people there are about, by cells of the square: what a walker sees at a glance and keeps out of. */
  private busy = new Float32Array(0);

  constructor(square: Square, seed = 11) {
    this.square = square;
    this.rnd = random(seed);
    this.survey();
    for (const spot of square.spots) this.people.push(this.person(spot, -1));
    this.census();
    square.streams.forEach((s, i) => this.fill(i, s.walkers));
  }

  /* ── Setting up ── */

  private survey() {
    const { streams, walls } = this.square;
    this.walls = streams.map((s) => walls.filter((w) => w.some((p) => p.z > s.top - 8 && p.z < s.bottom + 8)));
    this.ways = this.walls.map((w) => ways(w));
    this.gatherKnots();
    this.wide = Math.ceil((this.square.width + PAST.left + PAST.right) / CELL) + 4;
    this.busy = new Float32Array(this.wide * (Math.ceil((this.square.depth + PAST.top) / CELL) + 5));
  }

  /* ── How busy it is ── */

  /** The four cells round a point, and how much of it each has. */
  private cells(x: number, z: number): [at: number, a: number, b: number] | null {
    const u = (x + PAST.left) / CELL + 1, v = (z + PAST.top) / CELL + 1, i = Math.floor(u), j = Math.floor(v);
    return i < 0 || j < 0 || i > this.wide - 2 || (j + 2) * this.wide > this.busy.length ? null : [j * this.wide + i, u - i, v - j];
  }
  private count(p: Point) {
    const c = this.cells(p.x, p.z), { busy, wide } = this;
    if (!c) return;
    const [at, a, b] = c;
    busy[at]! += (1 - a) * (1 - b);
    busy[at + 1]! += a * (1 - b);
    busy[at + wide]! += (1 - a) * b;
    busy[at + wide + 1]! += a * b;
  }
  private census() {
    this.busy.fill(0);
    for (const p of this.people) this.count(p);
  }
  /** People to a square metre, about here. */
  private crowding(x: number, z: number): number {
    const c = this.cells(x, z), { busy, wide } = this;
    if (!c) return 0;
    const [at, a, b] = c;
    return ((busy[at]! * (1 - a) + busy[at + 1]! * a) * (1 - b) + (busy[at + wide]! * (1 - a) + busy[at + wide + 1]! * a) * b) / (CELL * CELL);
  }

  private person(home: Spot | null, stream: number): Person {
    const rnd = this.rnd, from = home?.way?.[0] ?? home, x = from?.x ?? 0, z = from?.z ?? 0;
    const heading = home?.way ? Math.atan2(home.x - x, home.z - z) : (home?.heading ?? 0);
    // Paces of people on a street: about 1.3 m/s, some strolling, some late.
    const pace = Math.min(1.75, Math.max(0.85, 1.28 + (rnd() + rnd() + rnd() - 1.5) * 0.44));
    return {
      id: this.people.length, look: this.looks++, street: stream >= 0 || this.people.length < this.square.gathering, wheels: false, x, z, heading, speed: 0, px: x, pz: z, ph: heading, pw: 0, pa: 0, walked: rnd() * 3, stride: 0, pace, want: heading, go: 0,
      doing: home && !home.way ? 'stand' : 'walk', talk: home?.talk ?? false, stream, home, way: home?.way?.slice(1) ?? [], with: null, side: 0, back: 0, followers: 0, until: 0, held: 0, hailed: -1, to: null, awake: true,
    };
  }

  private fill(stream: number, count: number) {
    const rnd = this.rnd;
    this.index(this.people);
    for (let left = count; left > 0; ) {
      const n = Math.min(left, rnd() < 0.7 ? 1 : rnd() < 0.8 ? 2 : 3);
      const party = this.party(n, stream);
      let placed = false;
      for (let tries = 0; tries < 40 && !placed; tries++) {
        const { from, way: rest } = this.trip(stream, tries ? 1 : 5);
        const way = [from, ...rest];
        let total = 0;
        for (let i = 1; i < way.length; i++) total += Math.hypot(way[i]!.x - way[i - 1]!.x, way[i]!.z - way[i - 1]!.z);
        let along = rnd() * total, i = 1;
        for (; i < way.length - 1; i++) {
          const l = Math.hypot(way[i]!.x - way[i - 1]!.x, way[i]!.z - way[i - 1]!.z);
          if (along <= l) break;
          along -= l;
        }
        const a = way[i - 1]!, b = way[i]!, l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const at = { x: a.x + ((b.x - a.x) * along) / l, z: a.z + ((b.z - a.z) * along) / l };
        placed = this.place(party, at, way.slice(i), tries > 30 ? 0.55 : 1.05 - tries * 0.012);
      }
      // No room for them anywhere: they do not come.
      if (!placed) this.people.length -= n;
      left -= n;
    }
  }

  private party(n: number, stream: number): Person[] {
    const party = Array.from({ length: n }, () => {
      const p = this.person(null, stream);
      this.people.push(p);
      return p;
    });
    const lead = party[0]!;
    lead.followers = n - 1;
    lead.wheels = n === 1 && this.square.streams[stream]!.lie !== 'even' && !this.people.some((p) => p.wheels && p.stream === stream);
    const first = this.rnd() < 0.5 ? 1 : -1;
    party.forEach((p, i) => {
      if (!i) return;
      p.with = lead;
      p.side = (i === 1 ? first : -first) * 0.68;
      p.back = i === 1 ? 0.08 : -0.12;
      p.pace = lead.pace = Math.min(lead.pace, 1.25);
    });
    return party;
  }

  /** Somewhere to come from and somewhere to go, both out of sight. */
  private errand(stream: number): { from: Point; to: Point } {
    const { rnd, square } = this, s = square.streams[stream]!;
    const left = -PAST.left, right = square.width + PAST.right, deep = s.bottom - s.top;
    const z = () => s.top + deep * (0.02 + 0.96 * depth(s.lie, rnd));
    // Nobody comes out from behind a word.
    const side = (r: boolean): Point => {
      for (let i = 0; ; i++) {
        const p = { x: r ? right : left, z: z() };
        if (i > 8 || !this.walls[stream]!.some((w) => away(w, p.x, p.z) < 2.2)) return p;
      }
    };
    const kind = rnd(), way = rnd() < 0.5;
    if (s.top < 0 && kind > 0.62) {
      const top = { x: rnd() * square.width, z: s.top }, other = side(rnd() < 0.5);
      return way ? { from: top, to: other } : { from: other, to: top };
    }
    return { from: side(way), to: side(!way) };
  }

  /** An errand and the way there: of a few, the one through the fewest people. Where it is busy, few go right round the words. */
  private trip(stream: number, choices = 5): { from: Point; way: Point[] } {
    let best = Infinity, chosen!: { from: Point; way: Point[] };
    for (let i = 0; i < choices; i++) {
      const { from, to } = this.errand(stream), way = this.route(stream, from, to);
      let sum = 0, n = 0, a = from;
      for (const b of way) {
        const steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / CELL));
        for (let k = 0; k < steps; k++, n++) sum += this.crowding(a.x + ((b.x - a.x) * k) / steps, a.z + ((b.z - a.z) * k) / steps) ** 2;
        a = b;
      }
      const cost = Math.sqrt(sum / n) + (way.length > 1 && this.square.streams[stream]!.lie !== 'even' ? 0.3 : 0) + this.rnd() * 0.12;
      if (cost < best) {
        best = cost;
        chosen = { from, way };
      }
    }
    return chosen;
  }

  private route(stream: number, from: Point, to: Point): Point[] {
    const path = this.ways[stream]!.find(from, to), walls = this.walls[stream]!, rnd = this.rnd;
    // Nobody cuts a corner exactly where the last one did.
    return path.map((p, i) => {
      if (i === path.length - 1) return p;
      const a = i ? path[i - 1]! : from, b = path[i + 1]!;
      const u = Math.hypot(p.x - a.x, p.z - a.z) || 1, v = Math.hypot(b.x - p.x, b.z - p.z) || 1;
      const ox = (p.x - a.x) / u - (b.x - p.x) / v, oz = (p.z - a.z) / u - (b.z - p.z) / v, l = Math.hypot(ox, oz) || 1, by = rnd() ** 1.6 * 3.2;
      const q = { x: p.x + (ox / l) * by, z: p.z + (oz / l) * by };
      return walls.some((w) => inside(w, q.x, q.z)) || q.x < 0 || q.x > this.square.width ? p : q;
    });
  }

  private place(party: Person[], at: Point, way: Point[], gap: number): boolean {
    const lead = party[0]!, heading = Math.atan2(way[0]!.x - at.x, way[0]!.z - at.z), walls = this.walls[lead.stream]!;
    const spots = party.map((p) => slot(at.x, at.z, heading, p));
    if (spots.some((s) => walls.some((w) => inside(w, s.x, s.z)) || this.crowded(s, gap, party))) return false;
    party.forEach((p, i) => {
      Object.assign(p, spots[i], { heading, ph: heading, want: heading, speed: p.pace, go: p.pace, stride: strideAt(p.pace), way: i ? [] : way, doing: 'walk', to: null, talk: false });
      p.px = p.x;
      p.pz = p.z;
      p.pw = p.walked;
      p.pa = p.stride;
      this.enter(p);
      this.count(p);
    });
    return true;
  }

  private crowded(at: Point, gap: number, not: Person[]) {
    let hit = false;
    this.around(at.x, at.z, gap, (q) => {
      if (!hit && !not.includes(q) && Math.hypot(q.x - at.x, q.z - at.z) < gap) hit = true;
    });
    return hit;
  }

  /* ── Who is near ── */

  private key(x: number, z: number) {
    return Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
  }
  private enter(p: Person) {
    const k = this.key(p.x, p.z), list = this.grid.get(k);
    if (list) list.push(p);
    else this.grid.set(k, [p]);
  }
  private index(people: Person[]) {
    this.grid.clear();
    for (const p of people) this.enter(p);
  }
  private around(x: number, z: number, r: number, see: (p: Person) => void) {
    for (let a = Math.floor((x - r) / CELL); a <= Math.floor((x + r) / CELL); a++) {
      for (let b = Math.floor((z - r) / CELL); b <= Math.floor((z + r) / CELL); b++) {
        const list = this.grid.get(a * 4096 + b);
        if (list) for (const p of list) see(p);
      }
    }
  }

  /** Everyone standing in conversation, as one round thing each. */
  private gatherKnots() {
    const { spots, gathering } = this.square, groups = new Map<number, Point[]>();
    for (const s of spots.slice(0, gathering)) if (s.group) groups.set(s.group, [...(groups.get(s.group) ?? []), s]);
    this.still = [...groups.values()].map((g) => {
      const x = g.reduce((a, p) => a + p.x, 0) / g.length, z = g.reduce((a, p) => a + p.z, 0) / g.length;
      return { x, z, r: Math.max(...g.map((p) => Math.hypot(p.x - x, p.z - z))) + 0.42 };
    });
  }
  private still: Knot[] = [];
  private knots: Knot[] = [];

  /* ── A step ── */

  /** Move everyone between two depths of the square on by one step; the rest wait where they are. */
  step(from = -Infinity, to = Infinity) {
    this.time += STEP;
    this.tick++;
    const awake = (this.awake.length = 0, this.awake);
    for (const p of this.people) {
      p.awake = p.z > from && p.z < to;
      p.px = p.x;
      p.pz = p.z;
      p.ph = p.heading;
      p.pw = p.walked;
      p.pa = p.stride;
      if (p.awake) awake.push(p);
      else {
        p.stride = p.pa = p.doing === 'walk' ? p.stride : 0;
        // Those who came late come again for whoever scrolls back.
        if (p.home?.way && p.doing === 'stand') this.sendBack(p);
      }
    }
    this.index(awake);
    if (this.tick % 10 === 1) this.census();
    if (this.tick % 20 === 0) this.meet(awake);
    this.knots = [...this.still];
    for (const p of awake) if (p.doing === 'meet' && p.speed < 0.3) this.knots.push({ x: p.x + Math.sin(p.to!.heading) * 0.45, z: p.z + Math.cos(p.to!.heading) * 0.45, r: 0.85 });
    for (const p of awake) this.decide(p);
    for (const p of awake) this.move(p);
    this.part(awake);
    for (const p of awake) this.settle(p);
  }

  private sendBack(p: Person) {
    const [from, ...way] = p.home!.way as [Point, ...Point[]], heading = Math.atan2(p.home!.x - from.x, p.home!.z - from.z);
    Object.assign(p, { x: from.x, z: from.z, px: from.x, pz: from.z, way, doing: 'walk', speed: 0, go: 0, heading, ph: heading, want: heading });
  }

  /** Somebody up there means one of them: whoever is nearest stops, looks up and waves, then goes on. */
  hail(at: Point, from: number, to: number): Person | null {
    let best = 16, who: Person | null = null;
    for (const p of this.people) {
      if (p.stream < 0 || p.doing !== 'walk' || p.with || p.x < 0.5 || p.x > this.square.width - 0.5 || p.z < from || p.z > to) continue;
      const d = Math.hypot(p.x - at.x, p.z - at.z);
      if (d < best) {
        best = d;
        who = p;
      }
    }
    if (who) {
      const on = who.speed * 0.45, place = { x: who.x + Math.sin(who.heading) * on, z: who.z + Math.cos(who.heading) * on };
      Object.assign(who, { doing: 'stop', hailed: 0, until: Infinity, to: { ...place, heading: (this.rnd() - 0.5) * 0.5, talk: false, group: 0 } });
    }
    return who;
  }

  /** Two who pass find they know each other. */
  private meet(awake: Person[]) {
    const { rnd, square } = this;
    let talking = 0, roaming = 0;
    for (const p of awake) if (p.stream >= 0) (p.doing === 'walk' ? roaming++ : talking++);
    if (!roaming || talking > roaming * 0.16) return;
    const p = awake[Math.floor(rnd() * awake.length)]!;
    if (p.stream < 0 || p.doing !== 'walk' || p.with || p.followers || p.x < 1 || p.x > square.width - 1) return;
    const walls = this.walls[p.stream]!;
    const open = (x: number, z: number) => !walls.some((w) => reach(w, x, z, 1, 0) < 0.7 || reach(w, x, z, -1, 0) < 0.7);
    let other: Person | null = null, best = 4.5;
    this.around(p.x, p.z, 4.5, (q) => {
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (q === p || q.doing !== 'walk' || q.with || q.followers || d > best || d < 1.6 || Math.abs(turn(p.heading, q.heading)) < 1.9) return;
      const ahead = Math.abs(turn(p.heading, Math.atan2(q.x - p.x, q.z - p.z)));
      if (ahead < 0.9 && open((p.x + q.x) / 2, (p.z + q.z) / 2)) {
        best = d;
        other = q;
      }
    });
    const until = this.time + 9 + rnd() * 16;
    if (other) {
      const q = other as Person, mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2, a = Math.atan2(q.x - p.x, q.z - p.z) + (rnd() - 0.5) * 0.8;
      const sx = Math.sin(a) * 0.45, sz = Math.cos(a) * 0.45;
      Object.assign(p, { doing: 'meet', until, to: { x: mx - sx, z: mz - sz, heading: a, talk: true, group: 0 } });
      Object.assign(q, { doing: 'meet', until, to: { x: mx + sx, z: mz + sz, heading: a + Math.PI, talk: true, group: 0 } });
    } else if (rnd() < 0.3 && open(p.x, p.z)) {
      // Somebody just stops: a message, a look round.
      const ahead = { x: p.x + Math.sin(p.heading) * 0.8, z: p.z + Math.cos(p.heading) * 0.8 };
      Object.assign(p, { doing: 'stop', until: this.time + 4 + rnd() * 7, to: { ...ahead, heading: p.heading + (rnd() - 0.5) * 1.6, talk: false, group: 0 } });
    }
  }

  /** Where this person is making for, and how fast they would like to go. */
  private aim(p: Person): { x: number; z: number; pace: number; arrive: boolean } {
    const v = this.visitor;
    if (p.doing !== 'walk') {
      const place = p.doing === 'stand' ? p.home! : p.to!;
      const to = yieldTo(place, v), d = Math.hypot(to.x - p.x, to.z - p.z);
      return { x: to.x, z: to.z, pace: Math.min(p.pace, d * 1.5), arrive: true };
    }
    if (Math.hypot(p.x - v.x, p.z - v.z) < v.room) {
      // Caught where the visitor wants to be: straight out of the way first.
      const out = Math.atan2(p.x - v.x, p.z - v.z) + turn(Math.atan2(p.x - v.x, p.z - v.z), p.heading) * 0.35;
      return { x: p.x + Math.sin(out) * 2, z: p.z + Math.cos(out) * 2, pace: 1.3, arrive: false };
    }
    if (p.with) {
      const l = p.with, ahead = 1.6, s = slot(l.x, l.z, l.heading, p);
      const dx = Math.sin(l.heading), dz = Math.cos(l.heading), lag = (s.x - p.x) * dx + (s.z - p.z) * dz;
      return { x: s.x + dx * ahead, z: s.z + dz * ahead, pace: Math.max(0, Math.min(1.7, l.speed + lag * 0.8)), arrive: false };
    }
    while (p.way.length > 1) {
      const [a, b] = p.way as [Point, Point], l = Math.hypot(b.x - p.x, b.z - p.z);
      const seen = Math.hypot(a.x - p.x, a.z - p.z) < 1 || (this.tick + p.id) % 12 === 0 && (this.walls[p.stream] ?? NONE).every((w) => reach(w, p.x, p.z, (b.x - p.x) / l, (b.z - p.z) / l) > l);
      if (!seen) break;
      p.way.shift();
    }
    const to = p.way[0]!;
    return { x: to.x, z: to.z, pace: p.pace, arrive: false };
  }

  private decide(p: Person) {
    const aim = this.aim(p), dx = aim.x - p.x, dz = aim.z - p.z, far = Math.hypot(dx, dz);
    if (aim.arrive && (far < 0.1 || (p.speed < 0.05 && far < 0.22))) {
      p.go = 0;
      p.want = p.doing === 'stand' ? p.home!.heading : p.to!.heading;
      return;
    }
    if ((this.tick + p.id) % THINK) {
      if (aim.arrive) p.go = Math.min(p.go, aim.pace);
      return;
    }
    const ideal = Math.atan2(dx, dz), sight = aim.arrive ? Math.min(SIGHT, far + 0.2) : SIGHT;
    const walls = p.stream >= 0 ? this.walls[p.stream]! : NONE;
    // People talking are walked round, never between.
    const knots = p.doing === 'walk' ? this.knots.filter((k) => Math.abs(k.x - p.x) < sight && Math.abs(k.z - p.z) < sight) : [];
    // Only those who could be met in time.
    const near = LIST;
    near.length = 0;
    this.around(p.x, p.z, sight, (q) => {
      if (q === p) return;
      const x = q.x - p.x, z = q.z - p.z, d = x * x + z * z;
      if (d > sight * sight) return;
      const friend = q.with === p || p.with === q || (p.with && p.with === q.with) || (p.doing === 'meet' && q.doing === 'meet' && q.until === p.until);
      if (friend) return;
      if (p.doing === 'walk' && q.speed < 0.1 && ((q.doing === 'stand' && q.home!.group) || q.doing === 'meet')) return;
      // Behind and not catching up: not our business.
      if (x * Math.sin(p.heading) + z * Math.cos(p.heading) < -0.3) return;
      near.push(q);
    });
    let best = Infinity, choice = ideal, room = sight;
    const pace = Math.max(0.5, aim.pace), v = this.visitor, within = Math.hypot(p.x - v.x, p.z - v.z) < v.room;
    for (let i = 0; i < LOOKS; i++) {
      // Fine steps near the straight way, wide ones at the sides.
      const k = (i + 1) >> 1, off = (i & 1 ? 1 : -1) * SPREAD * (k / ((LOOKS - 1) / 2)) ** 1.35;
      const a = ideal + off, sx = Math.sin(a), sz = Math.cos(a);
      const base = 1 - Math.cos(off);
      let f = sight;
      for (const w of walls) {
        const d = reach(w, p.x, p.z, sx, sz);
        if (d < f) f = d;
      }
      if (v.room > 0 && !within) f = Math.min(f, circle(v.x - p.x, v.z - p.z, sx * pace, sz * pace, v.room, sight / pace) * pace);
      for (const k of knots) f = Math.min(f, circle(k.x - p.x, k.z - p.z, sx, sz, k.r, sight));
      for (const q of near) {
        if (f <= 0) break;
        const t = circle(q.x - p.x, q.z - p.z, sx * pace - Math.sin(q.heading) * q.speed, sz * pace - Math.cos(q.heading) * q.speed, BODY * 2 + 0.16, f / pace);
        const d = t * pace;
        if (d < f) f = d;
      }
      // The turn it costs, against how soon it is blocked, and a liking for the way they are going.
      const cost = base + 2.4 * (1 - f / sight) ** 4 + 0.12 * (1 - Math.cos(turn(p.heading, a)))
        + (p.stream < 0 ? 0 : 0.7 * Math.min(1.2, this.crowding(p.x + sx * 2.6, p.z + sz * 2.6)));
      if (cost < best) {
        best = cost;
        choice = a;
        room = f;
      }
    }
    p.want = choice;
    p.go = Math.min(aim.pace, Math.max(0, room - 0.05) / REACTION);
    if (p.followers) {
      // Wait for whoever has fallen behind.
      let lag = 0;
      this.around(p.x, p.z, 4, (q) => {
        if (q.with === p) lag = Math.max(lag, (p.x - q.x) * Math.sin(p.heading) + (p.z - q.z) * Math.cos(p.heading));
      });
      p.go *= 1 - Math.min(0.55, Math.max(0, lag - 0.9) * 0.4);
    }
  }

  private move(p: Person) {
    const off = turn(p.heading, p.want);
    // Standing people turn slowly on the spot; walkers lean into a turn over about a pace.
    const rate = p.go === 0 && p.speed < 0.2 ? 1.6 : 2.7;
    const most = (p.speed < 0.3 ? 2.6 : 1.9) * STEP;
    p.heading += Math.max(-most, Math.min(most, off * rate * STEP));
    // A sharp turn is taken slowly, from standing on the spot.
    const go = p.go * Math.max(0.12, Math.cos(Math.min(1.5, Math.abs(off) * 0.85)));
    p.speed += Math.max(-1.9 * STEP, Math.min(1.1 * STEP, (go - p.speed) * 3.4 * STEP));
    if (p.speed < 0.02 && p.go === 0) p.speed = 0;
    p.x += Math.sin(p.heading) * p.speed * STEP;
    p.z += Math.cos(p.heading) * p.speed * STEP;
  }

  /** Bodies do not pass through each other. */
  private part(awake: Person[]) {
    for (let round = 0; round < 2; round++) {
      for (const p of awake) {
        this.around(p.x, p.z, 0.6, (q) => {
          if (q.id <= p.id) return;
          const dx = q.x - p.x, dz = q.z - p.z, d2 = dx * dx + dz * dz, least = BODY * 2;
          if (d2 >= least * least) return;
          const d = Math.sqrt(d2) || 1e-3, by = (least - d) * 0.5;
          const a = p.doing === 'walk' ? 1 : 0.35, b = q.doing === 'walk' ? 1 : 0.35, k = (by * 2) / (a + b);
          // A touch to the side as well, so two who meet head on slip by.
          const ux = dx / d, uz = dz / d;
          p.x -= ux * k * a;
          p.z -= uz * k * a;
          q.x += ux * k * b;
          q.z += uz * k * b;
        });
      }
    }
  }

  private settle(p: Person) {
    if (p.stream >= 0) for (const w of this.walls[p.stream]!) pushOut(w, p);
    const moved = Math.hypot(p.x - p.px, p.z - p.pz);
    const real = moved / STEP;
    p.stride += (strideAt(real > 0.03 ? real : 0) - p.stride) * 0.22;
    if (p.stride < 0.01) p.stride = 0;
    // The feet: ground covered over the length of the step being taken.
    p.walked += moved / Math.max(0.3, p.stride);
    if (p.home?.way && p.doing === 'walk' && Math.hypot(p.home.x - p.x, p.home.z - p.z) < 1.1) p.doing = 'stand';
    if (p.stream < 0) return;
    // The arm goes up once they stand still and face us, and is down again before they walk.
    if (p.hailed > 0 || (p.hailed === 0 && p.stride === 0 && Math.abs(turn(p.heading, p.to!.heading)) < 0.35)) {
      p.hailed += STEP;
      if (p.hailed >= WAVE) {
        p.hailed = -1;
        p.until = 0;
      }
    }
    if ((p.doing === 'meet' || p.doing === 'stop') && this.time > p.until) {
      p.doing = 'walk';
      p.to = null;
      this.reroute(p);
    }
    if (p.doing !== 'walk' || p.with) return;
    // Stuck in a press of people: anybody would think again, and go where there is room.
    p.held = p.speed < 0.15 ? p.held + STEP : 0;
    if (p.held > 1.6) {
      p.held = -this.rnd();
      let best = Infinity;
      for (let i = 0; i < 5; i++) {
        const way = this.route(p.stream, p, this.errand(p.stream).to), a = Math.atan2(way[0]!.x - p.x, way[0]!.z - p.z), busy = this.crowding(p.x + Math.sin(a) * 3, p.z + Math.cos(a) * 3);
        if (busy < best) {
          best = busy;
          p.way = way;
        }
      }
    }
    const end = p.way[p.way.length - 1]!, w = this.square.width, s = this.square.streams[p.stream]!;
    const out = p.x < -PAST.left + 0.4 || p.x > w + PAST.right - 0.4 || (s.top < 0 && p.z < s.top + 0.4);
    if (out && Math.hypot(end.x - p.x, end.z - p.z) < 4) this.again(p);
  }

  private reroute(p: Person) {
    const end = p.way[p.way.length - 1] ?? this.errand(p.stream).to;
    p.way = this.route(p.stream, p, end);
  }

  /** Off the edge and out of sight: come back as somebody else, from somewhere else. */
  private again(p: Person) {
    const party = [p, ...(p.followers ? this.people.filter((q) => q.with === p) : [])];
    for (let i = 0; i < 6; i++) {
      const { from, way } = this.trip(p.stream);
      if (this.place(party, from, way, 0.9)) return;
    }
    // No gap at the edge just now: turn round and walk back in.
    p.way = this.route(p.stream, p, this.errand(p.stream).to);
  }

  /* ── The page changed size ── */

  /** The same people on a new square: walkers keep their place in it, the rest go where their words went. */
  resize(square: Square) {
    const old = this.square;
    this.square = square;
    this.survey();
    const standing = this.people.filter((p) => p.home), walking = this.people.filter((p) => !p.home);
    this.people = [];
    square.spots.forEach((home, i) => {
      const p = standing[i] ?? this.person(home, -1);
      Object.assign(p, { id: this.people.length, street: i < square.gathering, home, x: home.x, z: home.z, px: home.x, pz: home.z, heading: home.heading, ph: home.heading, want: home.heading, speed: 0, go: 0, stride: 0, pa: 0, pw: p.walked, talk: home.talk, doing: 'stand', way: [] });
      this.people.push(p);
    });
    this.census();
    square.streams.forEach((s, i) => {
      const was = old.streams[i], wide = (x: number) => (x < 0 ? x : x > old.width ? x - old.width + square.width : (x / old.width) * square.width);
      // Among the names there is no telling which street a place has become: those few start again.
      let kept = s.lie === 'even' ? [] : walking.filter((p) => p.stream === i);
      if (kept.length > s.walkers) {
        const stay = new Set(kept.slice(0, s.walkers));
        kept = kept.filter((p) => stay.has(p));
        for (const p of kept) if (p.with && !stay.has(p.with)) p.with = null;
        for (const p of kept) p.followers = kept.filter((q) => q.with === p).length;
      }
      for (const p of kept) {
        p.id = this.people.length;
        const put = (q: Point): Point => ({ x: wide(q.x), z: s.top + ((q.z - was!.top) / (was!.bottom - was!.top)) * (s.bottom - s.top) });
        Object.assign(p, put(p));
        for (let k = 0; k < 4; k++) for (const w of this.walls[i]!) pushOut(w, p);
        if (p.to) Object.assign(p, { to: null, doing: 'walk', hailed: -1 });
        if (!p.with) p.way = this.route(i, p, put(p.way[p.way.length - 1] ?? this.errand(i).to));
        p.px = p.x;
        p.pz = p.z;
        this.people.push(p);
      }
      if (kept.length < s.walkers) this.fill(i, s.walkers - kept.length);
    });
    for (let i = 0; i < 6; i++) {
      this.index(this.people);
      this.part(this.people);
      for (const p of this.people) if (p.stream >= 0) for (const w of this.walls[p.stream]!) pushOut(w, p);
    }
    for (const p of this.people) {
      p.px = p.x;
      p.pz = p.z;
    }
  }
}

type Knot = Point & { r: number };
const NONE: Poly[] = [];
const LIST: Person[] = [];

const slot = (x: number, z: number, heading: number, p: Person): Point => ({
  x: x + Math.cos(heading) * p.side - Math.sin(heading) * p.back,
  z: z - Math.sin(heading) * p.side - Math.cos(heading) * p.back,
});

/** When a point moving at (vx, vz) first comes within r of (x, z), or `most`. Already touching counts only while closing. */
function circle(x: number, z: number, vx: number, vz: number, r: number, most: number): number {
  const b = x * vx + z * vz;
  if (b <= 0) return most;
  // Closer than comfortable already: they may pass at the distance they have, but come no nearer.
  const near = x * x + z * z, c = Math.max(near - r * r, near * 0.04);
  const a = vx * vx + vz * vz, d = b * b - a * c;
  if (d <= 0) return most;
  return Math.min(most, (b - Math.sqrt(d)) / a);
}
