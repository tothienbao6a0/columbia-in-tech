/*
 * A head of steam: chaining moves makes the lion faster, and standing about
 * spends it. Nothing on screen says so; it is only felt, as speed (run.ts), a
 * wider view (camera.ts) and the rush at the edge of the frame (fx-motion.ts).
 */
import type { Beat } from './climb';

export const FLOW = {
  pounce: [0, 0.12, 0.2],
  vault: 0.09,
  crest: 0.12,
  kick: 0.14,
  wallrun: 0.12,
  bounce: 0.2,
  geyser: 0.25,
  /** Lost per second: running, and below `slow` m/s. */
  drain: 0.075,
  idle: 0.4,
  slow: 5,
} as const;

const worth = (b: Beat): number => (b.kind === 'pounce' ? FLOW.pounce[b.chain - 1] : b.kind === 'land' || b.kind === 'wall' ? 0 : FLOW[b.kind]);

/** Flow (0..1) one frame on. In the air it keeps. */
export function stepFlow(flow: number, beats: readonly Beat[], speed: number, air: boolean, dt: number): number {
  for (const b of beats) flow += worth(b);
  return Math.max(0, Math.min(1, flow) - (air ? 0 : speed < FLOW.slow ? FLOW.idle : FLOW.drain) * dt);
}
