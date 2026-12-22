import { describe, expect, it } from 'vitest';
import { FOOTER_VIEW, heldPose, spotAt } from './still';
import { R, onLoop } from './world';

const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: readonly number[]) => Math.hypot(a[0], a[1], a[2]);

describe('spotAt', () => {
  it('stands a spot its height above the planet, over its place on the loop', () => {
    const p = spotAt({ s: 0, offset: 32, alt: 5 });
    expect(len(p)).toBeCloseTo(R + 5, 6);
    expect(dot(p, onLoop(0, 32).dir) / len(p)).toBeCloseTo(1, 9);
  });
});

describe('heldPose', () => {
  const pose = heldPose(FOOTER_VIEW);

  it('stands up on the planet, its frame square', () => {
    expect(len(pose.up)).toBeCloseTo(1, 9);
    expect(len(pose.fwd)).toBeCloseTo(1, 9);
    expect(len(pose.right)).toBeCloseTo(1, 9);
    expect(dot(pose.up, pose.fwd)).toBeCloseTo(0, 9);
    expect(dot(pose.up, pose.right)).toBeCloseTo(0, 9);
    expect(dot(pose.fwd, pose.right)).toBeCloseTo(0, 9);
    expect(dot(pose.up, pose.pos) / len(pose.pos)).toBeCloseTo(1, 9);
  });

  it('faces what it looks at, with that to the right of nothing', () => {
    const to = pose.look.map((v, i) => v - pose.pos[i]);
    expect(dot(to, pose.fwd)).toBeGreaterThan(0);
    expect(Math.abs(dot(to, pose.right))).toBeLessThan(1e-6); // on the axis: neither left nor right
  });

  it('lights the ground between the eye and what it looks at', () => {
    expect(len(pose.ground)).toBeCloseTo(R, 6);
    const toEye = len(pose.ground.map((v, i) => v - pose.pos[i])), toLook = len(pose.ground.map((v, i) => v - pose.look[i]));
    expect(toEye).toBeLessThan(len(pose.look.map((v, i) => v - pose.pos[i])));
    expect(toLook).toBeLessThan(len(pose.look.map((v, i) => v - pose.pos[i])));
  });

  it('keeps the footer on the Flatiron’s axis, across the square from it and above its rooftops’ feet', () => {
    expect(FOOTER_VIEW.eye.s).toBe(FOOTER_VIEW.look.s);
    expect(FOOTER_VIEW.eye.offset).toBeLessThan(0); // the arch's side
    expect(FOOTER_VIEW.look.offset).toBeGreaterThan(0); // the Flatiron, across the walk
    expect(FOOTER_VIEW.eye.alt).toBeGreaterThan(FOOTER_VIEW.look.alt);
  });
});
