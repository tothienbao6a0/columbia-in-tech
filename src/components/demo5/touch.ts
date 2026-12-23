/*
 * A fingertip on silk. The cloth sticks to it and is drawn along until it can give no more, then slips under it;
 * let go, it springs back past where it was and settles. Lengths are in screen heights. No DOM here.
 */
import { clamp } from './cloth';

export type Touch = {
  /** The point of the cloth the finger has hold of. */
  x: number; y: number;
  /** How far that has been drawn, and how fast it is going. */
  dx: number; dy: number; vx: number; vy: number;
  /** How hard it presses, and how wide. */
  press: number; wide: number;
};
export type Hand = { x: number; y: number; /** 0 away, about 0.35 resting, 1 moving, more when pressed down. */ weight: number; /** Over small words it slips sooner: they stay under the pointer. */ slick?: boolean };

export const untouched = (): Touch => ({ x: 0, y: 0, dx: 0, dy: 0, vx: 0, vy: 0, press: 0, wide: 0.24 });

/** How far cloth is drawn before it slips. */
const GIVE = 0.065, GRIP = 0.12, STIFF = 130, LOSS = 7;

export function feel(t: Touch, hand: Hand, dt: number): Touch {
  const firm = clamp(hand.weight - 1), give = (GIVE + (GRIP - GIVE) * firm) * (hand.slick ? 0.2 : 1), ease = (rate: number) => 1 - Math.exp(-dt * rate);
  // Lifted off or not there yet: it takes hold where it comes down.
  const fresh = t.press < 0.02 && hand.weight > 0;
  let { x, y, dx, dy, vx, vy } = fresh ? { ...t, x: hand.x, y: hand.y, dx: 0, dy: 0, vx: 0, vy: 0 } : t;
  if (hand.weight >= 1) {
    const tx = hand.x - x, ty = hand.y - y, far = Math.hypot(tx, ty), held = far > give ? give / far : 1;
    // What it cannot follow, it slips.
    x += tx * (1 - held); y += ty * (1 - held);
    const nx = dx + (tx * held - dx) * ease(26), ny = dy + (ty * held - dy) * ease(26);
    if (dt > 0) { vx = clamp((nx - dx) / dt, -1.5, 1.5); vy = clamp((ny - dy) / dt, -1.5, 1.5); }
    dx = nx; dy = ny;
  } else {
    // Loose, in steps small enough to stay a spring however slow the frame.
    const steps = Math.max(1, Math.ceil(dt / 0.008)), h = dt / steps;
    for (let i = 0; i < steps; i++) { vx += (-STIFF * dx - LOSS * vx) * h; vy += (-STIFF * dy - LOSS * vy) * h; dx += vx * h; dy += vy * h; }
  }
  const press = t.press + (Math.min(hand.weight, 1.35) - t.press) * ease(hand.weight > t.press ? 14 : 3.2);
  return { x, y, dx, dy, vx, vy, press: hand.weight === 0 && press < 0.004 ? 0 : press, wide: t.wide + (0.24 + 0.06 * firm - t.wide) * ease(10) };
}
