/* What each thing the crowd does looks like, pure: laid over the pose somebody already had. */
import { gait, type Pose } from '../life-motion';
import type { Body } from '../person';
import { CROWD, GREETS, astray, type Folk } from './crowd';
import { clamp, len, smooth } from './vec';

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** An arm of theirs (left, or right) toward a pose, `k` of the way: swing, elbow, spread, and how far turned in. */
function armTo(p: Pose, b: Body, left: boolean, k: number, swing: number, elbow: number, out: number, turn = 0.15) {
  if (left) (p.armL = mix(p.armL, swing, k)), (p.elbowL = mix(p.elbowL, elbow, k)), (b.outL = mix(b.outL, out, k)), (b.turnL = mix(b.turnL, turn, k));
  else (p.armR = mix(p.armR, swing, k)), (p.elbowR = mix(p.elbowR, elbow, k)), (b.outR = mix(b.outR, out, k)), (b.turnR = mix(b.turnR, turn, k));
}

export function actOut(f: Folk, time: number, p: Pose, b: Body) {
  const s = f.seed, t = f.t;
  if (f.doing === 'loose' || f.doing === 'lie' || f.doing === 'rise') {
    // Limbs all ways while they fly, then flat out, then hands to the ground and up.
    const fly = f.doing === 'loose' ? 1 : f.doing === 'lie' ? 0.35 : 0.35 * (1 - smooth(0, 0.4, t)), w = time * 13 + s, up = f.doing === 'rise' ? Math.sin(Math.PI * clamp(t / CROWD.rise, 0, 1)) : 0;
    armTo(p, b, true, 1, fly * (1.5 + 0.9 * Math.sin(w)) + 0.9 * up, 0.4 + 0.5 * fly * Math.sin(w * 0.9 + 1), 0.9 * fly);
    armTo(p, b, false, 1, fly * (1.5 + 0.9 * Math.sin(w * 1.13 + 2)) + 0.9 * up, 0.4 + 0.5 * fly * Math.sin(w * 1.2), 0.9 * fly);
    p.hipL = fly * (0.25 + 0.5 * Math.sin(w * 0.8)) + 1.3 * up;
    p.hipR = fly * (0.25 + 0.5 * Math.sin(w * 0.8 + 2.4)) + 0.7 * up;
    p.kneeL = Math.max(0, fly * (0.5 + 0.4 * Math.sin(w)) + 1.7 * up);
    p.kneeR = Math.max(0, fly * (0.5 + 0.4 * Math.sin(w + 2)) + 1.2 * up);
    b.astride = 0.25 * fly;
    b.lean = 0.5 * up - 0.15 * fly;
    p.bob = -0.24 * f.h * up;
    p.sway = p.twist = p.shift = b.headYaw = 0;
    b.headPitch = 0.3 * up;
    return;
  }
  const moving = len(f.v), him = f.heed;
  if (astray(f) && f.doing !== 'ride') {
    gait(f.stride, clamp(moving / 1.4, 0, 1.75), p);
    if (moving < 0.2) (p.hipL = 0.04), (p.hipR = 0.02), (p.kneeL = p.kneeR = 0.05), (p.armL = p.armR = 0.05), (p.elbowL = p.elbowR = 0.2);
    b.lean = 0.02 + 0.045 * moving;
    b.outL = b.outR = 0.04;
  }
  if (f.doing !== 'ride') {
    // Eyes on him, and up if he is up there.
    b.headYaw = mix(b.headYaw, clamp(f.yaw, -1.15, 1.15), him);
    b.headPitch = mix(b.headPitch, clamp(-Math.atan2(f.high - 0.3, Math.max(1.5, f.off)), -0.8, 0.45), him);
    p.twist += clamp(f.yaw * 0.3, -0.4, 0.4) * him;
  }
  switch (f.doing) {
    case 'calm':
    case 'follow': {
      const facing = Math.abs(f.yaw) < 2 ? him : 0;
      if (f.temper === 'film') {
        // Both hands up with it, following him round.
        const k = facing * smooth(16, 12, f.off);
        armTo(p, b, true, k, 1.18, 1.05, -0.12, 0.45);
        if (!f.sits) armTo(p, b, false, k, 1.18, 1.05, -0.12, 0.45);
        b.headPitch += 0.08 * k;
      } else if (f.temper === 'shy') {
        const k = f.sits ? 0 : facing * smooth(6.5, 3.5, f.off);
        armTo(p, b, true, k, 1.05, 1.5, 0.1);
        armTo(p, b, false, k, 1.05, 1.5, 0.1);
        b.lean -= 0.22 * k;
      } else {
        // A wave with the elbow well bent, the hand beside the head and going side to side: never a straight arm held out, which reads as a salute.
        const on = facing * smooth(CROWD.sees, 13, f.off) * smooth(-0.35, 0.1, Math.sin(time * 0.9 + s * 1.9) + (f.temper === 'bold' ? 0.8 : 0));
        armTo(p, b, true, on, 1.05, 1.9, 0.5 + 0.34 * Math.sin(time * 10.5 + s), 0);
        if (f.doing === 'follow' && moving < 1) p.bob += 0.1 * Math.abs(Math.sin(time * 7 + s)) * on;
      }
      break;
    }
    case 'flee':
      armTo(p, b, true, 1, 2.5 + 0.5 * Math.sin(time * 19 + s), 0.5, 0.4);
      armTo(p, b, false, 1, 2.5 + 0.5 * Math.sin(time * 19 + s + 2), 0.5, 0.4);
      break;
    case 'meet': {
      const long = GREETS[f.greeting], k = smooth(0, 0.25, t) * (f.greeting === 'mount' ? 1 : smooth(long, long - 0.3, t));
      if (f.greeting === 'pet') {
        // One hand going over his mane.
        const rub = Math.sin(t * 7.5);
        armTo(p, b, false, k, 1.35 + 0.28 * rub, 0.35 - 0.2 * rub, 0.05 + 0.12 * rub);
        armTo(p, b, true, k, 1.1, 0.6, 0);
        b.lean = mix(b.lean, 0.3, k);
        b.headPitch = 0.25;
      } else if (f.greeting === 'hug') {
        armTo(p, b, true, k, 1.45, 0.7, 0.1, 0.7);
        armTo(p, b, false, k, 1.45, 0.7, 0.1, 0.7);
        b.lean = mix(b.lean, 0.42, k);
        b.headRoll = 0.4 * k * f.side;
        b.headYaw = 0;
        p.sway = 0.06 * Math.sin(t * 5) * k;
      } else if (f.greeting === 'five') {
        const slap = smooth(0.3, 0.58, t) - 0.35 * smooth(0.64, 0.85, t);
        armTo(p, b, false, k, 1.5 + 0.15 * slap, 1.5 - 0.55 * slap, 0.05); // bent all the way through, as the wave is
        p.bob += 0.13 * Math.max(0, Math.sin(Math.PI * smooth(0.4, 0.8, t)));
      } else {
        // A leg over.
        const leg = smooth(0.35, 0.9, t);
        armTo(p, b, true, k, 1.3, 0.5, 0);
        armTo(p, b, false, k, 1.3, 0.5, 0);
        (p.hipR = 1.4 * leg), (p.kneeR = 1.2 * leg), (b.lean = 0.35), (b.astride = 0.4 * leg);
        p.bob += 0.55 * leg;
      }
      break;
    }
    case 'ride': {
      // Astride, both hands in his mane; and one in the air when it gets good.
      const wild = clamp((moving - 9) / 5, 0, 1);
      p.sway = p.twist = p.shift = p.bob = 0;
      (p.hipL = p.hipR = 1.05), (p.kneeL = p.kneeR = 1.35), (b.astride = 0.62);
      armTo(p, b, false, 1, 1.15, 0.55, -0.1);
      armTo(p, b, true, 1, 1.15, 0.55, -0.1);
      armTo(p, b, true, wild, 2.1 + 0.25 * Math.sin(time * 9), 0.95, 0.25 + 0.2 * Math.sin(time * 11));
      b.lean = 0.22 + 0.12 * wild + 0.05 * Math.sin(time * 9) * wild;
      b.headPitch = -0.15;
      b.headYaw = 0;
      break;
    }
    case 'dust': {
      const w = Math.sin(t * 17);
      armTo(p, b, true, 1, 0.45 + 0.35 * w, 0.75, 0, 0.4);
      armTo(p, b, false, 1, 0.45 - 0.35 * w, 0.75, 0, 0.4);
      (b.lean = 0.42), (b.headPitch = 0.55), (b.headYaw = 0), (p.hipL = p.hipR = 0.1);
      break;
    }
    case 'fist':
      armTo(p, b, false, 1, 2.2 + 0.3 * Math.sin(t * 19), 1.15 + 0.35 * Math.sin(t * 19), 0.1);
      armTo(p, b, true, 1, 0.35, 1.7, 0.5, 0.9); // the other on the hip
      b.lean = 0.16;
      p.bob += 0.02 * Math.abs(Math.sin(t * 19));
      break;
  }
}
