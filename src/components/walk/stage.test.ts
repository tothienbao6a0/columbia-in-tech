import { describe, expect, it } from 'vitest';
import { CAM, FEEL } from './camera';
import { fabricBlocked } from './fabric';
import { buildWorld, isBlocked } from './layout';
import { TRAFFIC, partBounds } from './life-motion';
import { marginBlocked } from './margin';
import { LANDINGS, OPENING, ORBIT_SUN, STAGE, diveMix, fogAt, landingFor, landingPose, lerpLog, loopDelta, orbLife, orbitDistance, orbitS, sunToward, swingAt } from './stage';
import { K, LOOP, R, norm, toStreet, type Vec3 } from './world';

describe('hero stages', () => {
  it('puts the camera where the planet fills the orb', () => {
    const R = 130, px = 120, H = 900, fov = 47;
    const d = orbitDistance(R, px, H, fov);
    // Project the silhouette back: its angular radius must land on `px`.
    const focal = H / 2 / Math.tan((fov * Math.PI) / 360);
    expect(focal * Math.tan(Math.asin(R / d))).toBeCloseTo(px, 6);
    expect(orbitDistance(R, px * 2, H, fov)).toBeLessThan(d); // a bigger orb is a closer camera
  });
  it('dives from the orb to play and nothing jumps', () => {
    const a = diveMix(0), b = diveMix(1);
    expect(a).toEqual({ fall: 0, turn: 0, look: 0, open: 0, text: 1 });
    expect(b).toEqual({ fall: 1, turn: 1, look: 1, open: 1, text: 0 });
    let prev = a;
    for (let t = 0.01; t <= 1.0001; t += 0.01) {
      const m = diveMix(t);
      for (const k of ['fall', 'turn', 'look', 'open'] as const) {
        expect(m[k]).toBeGreaterThanOrEqual(prev[k] - 1e-12);
        expect(m[k] - prev[k]).toBeLessThan(0.06);
      }
      expect(m.text).toBeLessThanOrEqual(prev.text + 1e-12);
      prev = m;
    }
  });
  it('finishes swinging behind the lion before it comes down', () => {
    const swung = diveMix(0.72);
    expect(swung.turn).toBeCloseTo(1, 9);
    expect(swung.look).toBeCloseTo(1, 9); // and is looking ahead, not at the ground
    // Log altitude: from ~900 m it is still several metres up when the swing ends.
    expect(lerpLog(900, 1.5, swung.fall)).toBeGreaterThan(2);
  });
  it('clears the headline before the window covers it, and opens the window before landing', () => {
    expect(diveMix(0.3).text).toBe(0);
    expect(diveMix(0.62).open).toBeCloseTo(1, 9);
    expect(diveMix(0.62).fall).toBeLessThan(1);
  });
  it('spins the orb in and settles, then only breathes and leans toward the cursor', () => {
    expect(Math.abs(orbLife(0, 0, 0, 0).roll)).toBeGreaterThan(2);
    expect(orbLife(5, 1, 0, 0).roll).toBeCloseTo(0, 9);
    for (let t = 0; t < 60; t += 0.5) {
      const l = orbLife(t, 1, 0, 0);
      expect(Math.abs(l.pitch)).toBeLessThan(0.1);
      expect(Math.abs(l.yaw)).toBeLessThan(0.15);
    }
    expect(orbLife(0, 1, 1, 0).yaw).toBeGreaterThan(orbLife(0, 1, -1, 0).yaw);
  });
  it('falls in log space: most of the distance goes early, the last metres slow', () => {
    expect(lerpLog(1000, 10, 0)).toBeCloseTo(1000);
    expect(lerpLog(1000, 10, 1)).toBeCloseTo(10);
    expect(lerpLog(1000, 10, 0.5)).toBeCloseTo(100);
  });
  it('keeps street fog at street level and lifts it with altitude', () => {
    expect(fogAt(0)).toEqual({ near: 70, far: 220 });
    const d = orbitDistance(130, 130, 900, 47);
    const f = fogAt(d - 130);
    expect(f.near).toBeGreaterThan(d - 130); // the near face of the planet is clear
    expect(STAGE.fill).toBeLessThan(1);
  });
  it('lights the face of the orb you see, then hands over to the street sun', () => {
    // Camera on +z looking at the centre, screen-up +y: screen-left is −x.
    const view = [0, 0, 1] as const, up = [0, 1, 0] as const;
    const street = [0.8, 0.39, -0.33].map((v, _, a) => v / Math.hypot(...a)) as unknown as [number, number, number];
    const out: [number, number, number] = [0, 0, 0];
    const key = sunToward(out, view, up, street, 0);
    expect(Math.hypot(...key)).toBeCloseTo(1, 9);
    expect(key[2]).toBeGreaterThan(0.5); // toward the viewer: the face of the disc is lit (the street sun left it in shade)
    expect(key[1]).toBeGreaterThan(0); // from above
    expect(key[0]).toBeLessThan(0); // from the left
    expect(key[1] / key[2]).toBeCloseTo(ORBIT_SUN.up, 9);
    // The disc's centre takes N·L = key.z: on the ramp's lit band (coord 0.5 + 0.5·N·L past 0.62).
    expect(0.5 + 0.5 * key[2]).toBeGreaterThan(0.62);
    expect(sunToward(out, view, up, street, 1)).toEqual(street.map((v) => expect.closeTo(v, 9)));
    const mid = [...sunToward(out, view, up, street, 0.5)];
    expect(Math.hypot(...mid)).toBeCloseTo(1, 9);
    // Opposite lights cannot blend to nothing: it falls back to the street sun.
    const k0 = [...sunToward(out, view, up, street, 0)];
    const opposite = k0.map((v) => -v) as [number, number, number];
    expect(sunToward(out, view, up, opposite, 0.5)).toEqual(opposite);
  });
});

describe('the dive lands on a composed shot', () => {
  const blocked = (p: Vec3) => isBlocked(p) || marginBlocked(p) || fabricBlocked(p);
  it('lands on open ground, with the follow camera’s spot open behind (so it does not pull in on the mane)', () => {
    for (const l of LANDINGS) {
      const { pos, heading } = landingPose(l);
      expect(blocked(pos), l.name).toBe(false);
      const up = pos;
      const right: Vec3 = [heading[1] * up[2] - heading[2] * up[1], heading[2] * up[0] - heading[0] * up[2], heading[0] * up[1] - heading[1] * up[0]];
      const cam = norm([0, 1, 2].map((i) => pos[i] * R - heading[i] * CAM.back + right[i] * FEEL.shoulder) as Vec3);
      expect(blocked(cam), `${l.name} camera`).toBe(false);
      // Facing the way it was composed: the heading is a unit tangent.
      expect(Math.hypot(...heading)).toBeCloseTo(1, 9);
      expect(heading[0] * pos[0] + heading[1] * pos[1] + heading[2] * pos[2]).toBeCloseTo(0, 9);
    }
  });
  it('lands on pavement, not in a hedge or on a planted strip (it once stood in the Embarcadero’s)', () => {
    const planted = buildWorld().filter(({ part }) => ['grass', 'leaf', 'leafDeep'].includes(part.tone) && part.at[1] < 1.5);
    expect(planted.length).toBeGreaterThan(100);
    for (const l of [...LANDINGS, OPENING]) {
      const at = landingPose(l).pos.map((v) => v * R);
      for (const { frame, part } of planted) {
        const k = frame.bent ? 1 : (frame.scale ?? 1), d = at.map((v, i) => v - frame.origin[i]!);
        const on = (a: readonly number[]) => (d[0]! * a[0]! + d[1]! * a[1]! + d[2]! * a[2]!) / k;
        const [lo, hi] = partBounds(part);
        const under = Math.abs(on(frame.y)) < 3 && on(frame.x) > lo[0]! - 0.5 && on(frame.x) < hi[0]! + 0.5 && on(frame.z) > lo[2]! - 0.5 && on(frame.z) < hi[2]! + 0.5;
        expect({ l, under }).toEqual({ l, under: false });
      }
    }
  });
  it('keeps the lion and the camera out of the traffic’s lanes', () => {
    const CAR_HALF = 0.9;
    for (const l of LANDINGS) {
      const { pos, heading } = landingPose(l);
      const right: Vec3 = [heading[1] * pos[2] - heading[2] * pos[1], heading[2] * pos[0] - heading[0] * pos[2], heading[0] * pos[1] - heading[1] * pos[0]];
      const cam = norm([0, 1, 2].map((i) => pos[i] * R - heading[i] * CAM.back + right[i] * FEEL.shoulder) as Vec3);
      for (const [p, half, who] of [[pos, 0.5, 'lion'], [cam, 0.3, 'camera']] as const) {
        const st = toStreet(p);
        for (const { track } of TRAFFIC) {
          // Past the ends, beyond where the cars turn: the U-turn's radius (the lane) and half a bus.
          if (st.s < track.a - track.lane - 4.5 - half || st.s > track.b + track.lane + 4.5 + half) continue;
          const o = Math.abs(st.offset);
          expect(o < track.lane - CAR_HALF - half || o > track.lane + CAR_HALF + half, `${l.name} ${who} at ${st.offset.toFixed(2)}`).toBe(true);
        }
      }
    }
  });
  it('picks the nearest landing either way round the loop', () => {
    for (const l of LANDINGS) expect(landingFor(l.s * K + 3).name).toBe(l.name);
    expect(landingFor(LOOP - 2).name).toBe('flatiron'); // across the s = 0 seam
  });
  it('turns the globe the short way, a bounded amount, and finishes before the camera swings behind the lion', () => {
    let worst = 0;
    for (let s = 0; s < LOOP; s += 5) worst = Math.max(worst, Math.abs(loopDelta(s, landingFor(s).s * K)));
    expect(worst).toBeLessThan(LOOP * 0.15); // never more than ~54° of globe
    const from = LOOP - 20, to = 30;
    expect(orbitS(from, to, 0)).toBeCloseTo(from, 9);
    expect(orbitS(from, to, 1)).toBeCloseTo(to, 9);
    expect(loopDelta(from, orbitS(from, to, 0.2))).toBeGreaterThan(0); // across the seam, not back round the planet
    expect(loopDelta(from, orbitS(from, to, 0.2))).toBeLessThan(50)
    // The orbit and follow directions blend by diveMix's turn; at even weights they must already agree.
    for (let t = 0; t <= 1; t += 0.01) if (diveMix(t).turn >= 0.5) expect(swingAt(t)).toBeCloseTo(1, 9);
    expect(toStreet(landingPose(LANDINGS[0]).pos).s).toBeCloseTo(LANDINGS[0].s * K, 6);
  });
});

