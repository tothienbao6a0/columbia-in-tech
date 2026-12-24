/*
 * Small pieces of the world for the white pages under the pictures: a table, a
 * crowd, a hike, a talk, the lion and the planet itself, each cut out on nothing.
 * Only scripts/stills.mjs uses this, in development: the pages show what it wrote to public/cuts/.
 */
import { INK_LAYER } from '../walk/ink';
import { box, cone, cylinder, mulberry32, sphere, type Part } from '../walk/kit';
import { pickAppearance, type Appearance } from '../walk/person';
import { planeTree } from '../walk/props/street';
import { buildParts, type CanopyPart, type PropFrame } from '../walk/render';
import { createRenderer, createWorld, streetSun } from '../walk/scene';
import { R, norm, type Vec3 } from '../walk/world';
import { createCrowd } from '../roof/crowd';
import { axes, poseAt } from './flight';

type Who = { x: number; z: number; y?: number; /** 0 away from us, π toward. */ face: number; sit?: number; talk?: boolean; glass?: boolean; look?: Partial<Appearance> };
type Cut = { parts: CanopyPart[]; people: Who[]; lion?: { x: number; z: number; face: number }; /** Metres across what is in it. */ across: number; seed: number };

const PI = Math.PI;
/** Pixels to a line's width: these are shown small, and a hairline would not survive it. */
const INK = 3;
const disc = (d: number, tone: Part['tone'] = 'paving'): Part[] => [cylinder(0, -0.34, 0, d, 0.34, 'granite'), cylinder(0, -0.06, 0, d - 0.16, 0.08, tone)];
const tree = (x: number, z: number, k: number): CanopyPart[] => planeTree(5).parts.map((p: CanopyPart) => ({ ...p, at: [x + p.at[0] * k, p.at[1] * k, z + p.at[2] * k], size: p.size.map((v) => v * k) as Part['size'], ...(p.canopy && { canopy: { centre: [x + p.canopy.centre[0] * k, p.canopy.centre[1] * k, z + p.canopy.centre[2] * k] as [number, number, number], radius: p.canopy.radius * k } }) }));
const pine = (x: number, z: number, h: number): Part[] => [cylinder(x, 0, z, 0.2, h * 0.3, 'bark'), cone(x, h * 0.18, z, h * 0.52, h * 0.42, 'leafDeep'), cone(x, h * 0.42, z, h * 0.42, h * 0.36, 'leafDeep'), cone(x, h * 0.64, z, h * 0.3, h * 0.36, 'leaf')];
const chair = (x: number, z: number, a: number): Part[] => [box(x, 0.4, z, 0.46, 0.06, 0.46, 'bark', a), box(x - 0.22 * Math.sin(a), 0.44, z - 0.22 * Math.cos(a), 0.46, 0.5, 0.06, 'bark', a), cylinder(x, 0, z, 0.1, 0.4, 'iron')];
/** The kit's x runs to our left: everyone here is written as we see them. */
const ring = (x: number, z: number, n: number, rad: number, from: number): Who[] => Array.from({ length: n }, (_, i) => {
  const a = from + (i / n) * 2 * PI;
  return { x: x + rad * Math.sin(a), z: z + rad * Math.cos(a), face: a + PI, talk: i % 2 === 0, glass: i % 3 === 0 };
});

const dinner: Cut = (() => {
  const parts: CanopyPart[] = [...disc(5.6), cylinder(0, 0, 0, 0.7, 0.06, 'iron'), cylinder(0, 0.06, 0, 0.14, 0.66, 'iron'), cylinder(0, 0.7, 0, 2.3, 0.07, 'cream'), cylinder(0, 0.77, 0, 0.16, 0.24, 'glass'), sphere(0, 0.96, 0, 0.36, 'leaf')], people: Who[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 2 * PI + 0.25, x = 1.5 * Math.sin(a), z = 1.5 * Math.cos(a);
    parts.push(...chair(-x, z, -a + PI), cylinder(-0.82 * Math.sin(a), 0.77, 0.82 * Math.cos(a), 0.34, 0.025, 'limestone'), cylinder(-0.82 * Math.sin(a), 0.79, 0.82 * Math.cos(a), 0.22, 0.03, i % 2 ? 'red' : 'bronze'));
    people.push({ x, z, face: a + PI, sit: 0.46, talk: i % 2 === 0, glass: i % 3 === 1 });
  }
  return { parts, people, across: 6, seed: 3 };
})();
const reunion: Cut = { parts: [...disc(7.4, 'grass'), ...tree(-2.3, 1.7, 0.34)], people: [...ring(-1.7, 0.4, 4, 0.72, 0.4), ...ring(1, 1.5, 4, 0.74, 0.9), ...ring(0.5, -1.6, 3, 0.66, 0.2), ...ring(2.5, -0.5, 2, 0.5, 1), ...ring(-1.6, -1.9, 2, 0.5, 2.2)], across: 7.8, seed: 12 };
const hike: Cut = {
  parts: [...disc(6.8, 'grass'), box(-1, -0.02, 1, 2.6, 0.7, 1.7, 'granite', 0.3), box(-1.5, 0.6, 1.3, 1.5, 0.6, 1, 'granite', 0.6), ...pine(1.9, 1.5, 3.3), ...pine(2.35, 0.2, 2.2), ...pine(0.9, 2.2, 2.5), sphere(2.3, -0.1, -1, 0.6, 'granite', 0.6)],
  people: [{ x: -1.5, z: -1.1, face: 1.5, talk: true, look: { bottom: 'shorts' } }, { x: -0.6, z: -1.4, face: 0.9, look: { hairStyle: 'cap' } }, { x: 0.3, z: -0.9, face: 1.2, talk: true }, { x: 1.3, z: -0.2, face: 1.3, look: { bottom: 'shorts', hairStyle: 'cap' } }, { x: -2.1, z: 0.1, face: 1.3, look: { hairStyle: 'brim' } }],
  lion: { x: 1.2, z: -1.5, face: 1.3 }, across: 6.8, seed: 21,
};
const talk: Cut = {
  parts: [...disc(6.2), box(-0.9, 0, 1.6, 2.9, 0.3, 1.5, 'columbia', -0.25), ...[0, 1, 2, 3].flatMap((i) => chair(1.7 - i * 1.02, -0.3, 2.7)), ...[0, 1, 2].flatMap((i) => chair(1.6 - i * 1.02, -1.6, 2.7))],
  people: [{ x: 0.9, z: 1.35, y: 0.3, face: PI + 0.35, talk: true }, ...[0, 1, 2, 3].map((i) => ({ x: -1.7 + i * 1.02, z: -0.3, face: 0.44, sit: 0.46, glass: i === 2 })), ...[0, 2].map((i) => ({ x: -1.6 + i * 1.02, z: -1.6, face: 0.44, sit: 0.46 }))],
  across: 6.6, seed: 8,
};
/** The lion and a few of us, looking your way: come along. */
const come: Cut = { parts: disc(6.4), people: [{ x: -2.1, z: 0.4, face: PI - 0.35, glass: true }, { x: -1.35, z: 0.9, face: PI - 0.1, talk: true }, { x: 1, z: 0.9, face: PI + 0.2, talk: true, glass: true }, { x: 1.75, z: 0.4, face: PI + 0.35 }, { x: 2.3, z: -0.4, face: PI + 0.7, glass: true }], lion: { x: -0.3, z: -0.5, face: PI - 0.6 }, across: 6.8, seed: 33 };
export const CUTS: Record<string, Cut> = { dinner, reunion, hike, talk, come };

/** A data URL of a cut-out, or of the planet as the flight sees it at its highest. */
export async function cutOut(name: string, width: number): Promise<string> {
  const THREE = await import('three'), renderer = createRenderer(THREE, INK)!;
  const world = await createWorld(THREE, renderer, { small: false });
  world.sun.color.set('#ffeed6');
  world.inkPass.setSkyAlpha(0);
  const camera = new THREE.PerspectiveCamera(22, 1, 0.5, 900), up = new THREE.Vector3();
  if (name === 'planet') {
    const { eye, turn } = poseAt(4.95), u = norm(eye);
    world.setSize(width / INK, width / INK, INK);
    camera.position.set(...eye);
    camera.quaternion.set(...turn);
    camera.lookAt(0, 0, 0);
    const { up: top, right } = axes(camera.quaternion.toArray() as [number, number, number, number]);
    camera.up.set(...top);
    camera.fov = 58;
    camera.updateProjectionMatrix();
    world.horizon.group.visible = false;
    world.sun.shadow.intensity = 0;
    Object.assign(world.fog, { near: 5000, far: 9000 });
    world.aimSun(norm(u.map((v, i) => v + top[i]! * 0.8 - right[i]! * 0.65) as Vec3), up.set(...u).multiplyScalar(R), up);
    world.life.update(3, 0.02, u, right);
    world.soul.update(3, 0.02, u);
    world.frameSky(3, 0.02, camera, up.set(...u));
    world.render(camera);
    return renderer.domElement.toDataURL('image/png');
  }
  const cut = CUTS[name]!, O = 600, r = mulberry32(cut.seed), frame: PropFrame = { origin: [0, O, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  for (const o of world.scene.children) if (o !== world.sun && o !== world.hemi && o !== world.sun.target && !(cut.lion && o === world.lion.group)) o.visible = false;
  const built = buildParts(THREE, cut.parts.map((part) => ({ frame, part })), world.tones, world.ramp);
  built.group.traverse((o) => o.layers.enable(INK_LAYER));
  world.scene.add(built.group);
  const crowd = createCrowd(THREE, world, cut.people.map((p) => {
    const look = { ...pickAppearance(r, { hands: false, back: false }), long: false, ...p.look };
    if (look.top === 'coat' || look.top === 'dress') look.top = 'sweater';
    if (look.hairStyle === 'beanie') look.hairStyle = 'crop';
    return { at: new THREE.Matrix4().makeRotationY(-p.face).setPosition(-p.x, O + (p.y ?? 0), p.z), look, seed: r() * 40, sit: p.sit, talk: p.talk, glass: p.glass };
  }));
  crowd.update(4);
  if (cut.lion) {
    world.lion.update({ travel: 0, time: 2, dt: 0.02 } as Parameters<typeof world.lion.update>[0]);
    world.placeLion(new THREE.Vector3(-cut.lion.x, O, cut.lion.z), new THREE.Vector3(-Math.sin(cut.lion.face), 0, Math.cos(cut.lion.face)), new THREE.Vector3(0, 1, 0), 0);
  }
  Object.assign(world.fog, { near: 5000, far: 9000 });
  world.setSize(width / INK, width / INK, INK);
  const far = (cut.across * 0.66) / Math.tan((11 * PI) / 180), tip = 0.44;
  camera.position.set(0, O + 0.9 + far * Math.sin(tip), -far * Math.cos(tip));
  camera.lookAt(0, O + 0.9, 0);
  camera.updateProjectionMatrix();
  world.aimSun(streetSun([0, 1, 0], [0, 0, 1], [-1, 0, 0]).map((v, i) => v + (i === 1 ? 0.5 : 0)) as Vec3, up.set(0, O, 0).clone(), new THREE.Vector3(0, 1, 0));
  renderer.shadowMap.needsUpdate = true;
  camera.updateMatrixWorld();
  world.scene.updateMatrixWorld();
  world.inkPass.render(renderer, world.scene, camera);
  return renderer.domElement.toDataURL('image/png');
}
