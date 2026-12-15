/*
 * The world as three.js: renderer, palette, light, ground, sky, props, life,
 * the lion and the ink pass, built once. The home hero (Walk.tsx) and the
 * footer's view of Low (FooterWorld.tsx) each build one and drive it their
 * own way: the hero with a follow camera and its stages, the footer from a
 * held pose (still.ts). What moves is the same in both: the people, the
 * traffic, the birds, the lion on its rounds.
 */
import type * as THREE_NS from 'three';
import { INK_LAYER, createInk } from './ink';
import { TONES, type Tone } from './kit';
import { buildWorld, isBlocked } from './layout';
import { createLife } from './life';
import { marginBlocked, marginParts } from './margin';
import { fabricBlocked, fabricParts } from './fabric';
import { createLion } from './lion';
import { createSoul } from './soul';
import { SHADOW_INTENSITY, buildParts, toonRamp } from './render';
import { createGround } from './ground';
import { createHorizon } from './horizon';
import { createSigns } from './signs';
import { createSky } from './sky';
import { buildTerrain } from './terrain';
import type { Vec3 } from './world';

type Three = typeof THREE_NS;

/** The street sun, in metres from where it lights: up, behind the view and to its left (~22° up, low from the left). */
export const SUN = { up: 26, back: 22, left: 58 } as const;
export const SUN_DIST = Math.hypot(SUN.up, SUN.back, SUN.left);

/** The street sun's direction for a view standing on `up`, facing `fwd`, with `right` to its right (unit vectors). */
export function streetSun(up: Vec3, fwd: Vec3, right: Vec3, out: Vec3 = [0, 0, 0]): Vec3 {
  for (let i = 0; i < 3; i++) out[i] = (up[i] * SUN.up - fwd[i] * SUN.back - right[i] * SUN.left) / SUN_DIST;
  return out;
}

/** The renderer both views use, or null without WebGL. */
export function createRenderer(THREE: Three, pixel: number): THREE_NS.WebGLRenderer | null {
  let renderer: THREE_NS.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, premultipliedAlpha: false, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  renderer.setPixelRatio(pixel);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // crisp cel shadow shapes
  return renderer;
}

export type World = ReturnType<typeof createWorld>;

export function createWorld(THREE: Three, renderer: THREE_NS.WebGLRenderer, { small }: { small: boolean }) {
  // ── Palette: muted, warm stone and cool sky, one Columbia-blue accent ──
  const hex = (h: string) => new THREE.Color(h);
  const tones: Record<Tone, THREE_NS.Color> = {
    limestone: hex('#e8decb'),
    granite: hex('#b4b6b2'),
    brick: hex('#9a6656'),
    brownstone: hex('#8a5e4c'),
    copper: hex('#86b3a1'),
    bronze: hex('#6e5b45'),
    iron: hex('#38423f'),
    slate: hex('#76818c'),
    paving: hex('#cfc8b8'),
    asphalt: hex('#7c8783'), // warm, lighter: the road read as a flat slate slab
    leaf: hex('#8fb08e'),
    leafDeep: hex('#5e8a78'),
    grass: hex('#9dbb94'),
    bark: hex('#7b6250'),
    water: hex('#78aab8'),
    columbia: hex('#8fc0e0'),
    cream: hex('#f1e9d6'),
    glass: hex('#566874'),
    red: hex('#c9604f'),
  };
  if (Object.keys(tones).length !== TONES.length) throw new Error('tone palette out of date');
  const ramp = toonRamp(THREE);

  const scene = new THREE.Scene();
  const sky = createSky(THREE, { top: hex('#5eb2bb'), horizon: hex('#cfe8e2'), cloud: hex('#eef6f1'), cloudShade: hex('#a3d0cc') });
  scene.add(sky.mesh);
  const fog = new THREE.Fog(hex('#cfe6e2'), 70, 220);
  scene.fog = fog;

  // ── Light: a morning sun and sky that travel with you ──────
  const hemi = new THREE.HemisphereLight(hex('#bfe3e6'), hex('#b89a78'), 0.45); // cool sky, warm bounce off stone and brick
  const sun = new THREE.DirectionalLight(hex('#ffd6a0'), 2.6); // a low morning sun
  sun.castShadow = true;
  sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 160 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  sun.shadow.intensity = SHADOW_INTENSITY; // a cast shadow is the shade band, not a hole in the light
  scene.add(hemi, sun, sun.target);

  // ── World ──────────────────────────────────────────────────
  const ground = createGround(THREE, ramp, {
    paving: tones.paving,
    joint: hex('#c9bfae'),
    lawn: tones.grass,
    lawnDeep: hex('#90b177'),
    asphalt: tones.asphalt,
    marking: hex('#ece6d6'),
    sidewalk: hex('#d4cdbf'),
    kerb: hex('#b9b4aa'),
    gravel: hex('#cfc3a8'),
    water: tones.water,
  });
  ground.mesh.layers.enable(INK_LAYER);
  scene.add(ground.mesh);
  const horizon = createHorizon(THREE, { small });
  scene.add(horizon.group);
  // The streets of the loop, the blocks behind them (margin.ts) and the city over the rest of the planet (fabric.ts), in the same draws.
  const placed = [...buildWorld(), ...marginParts({ small }), ...fabricParts({ small })];
  const parts = buildParts(THREE, placed, tones, ramp);
  parts.group.traverse((o) => o.layers.enable(INK_LAYER));
  scene.add(parts.group);
  // Heights of everything solid, for climbing (terrain.ts): the same parts the renderer draws.
  const terrain = buildTerrain(THREE, placed);
  const life = createLife(THREE, ramp, { small });
  scene.add(life.group);
  const soul = createSoul(THREE, ramp, { small });
  scene.add(soul.group);
  // Hand-painted signs (banners, street blades, the subway plate, ghost signs): one atlas, one draw.
  const signs = createSigns(THREE, ramp, { anisotropy: renderer.capabilities.getMaxAnisotropy() });
  signs.group.traverse((o) => o.layers.enable(INK_LAYER));
  scene.add(signs.group);

  // ── The lion ───────────────────────────────────────────────
  const lion = createLion(THREE, ramp, { coat: hex('#d9b07a'), mane: hex('#a8592c'), paper: tones.cream });
  lion.group.traverse((o) => o.layers.enable(INK_LAYER));
  lion.group.matrixAutoUpdate = false;
  scene.add(lion.group);
  const streetBlocked = (p: Vec3) => isBlocked(p) || marginBlocked(p) || fabricBlocked(p);

  // ── Ink ────────────────────────────────────────────────────
  const inkPass = createInk(THREE, hex('#2a3236'), small ? 2 : 4);

  const lionX = new THREE.Vector3(), lionF = new THREE.Vector3(), lionU = new THREE.Vector3(), place = new THREE.Matrix4();
  const LION = 1.6;
  const lionScale = new THREE.Vector3(LION, LION, LION);
  const sunV = new THREE.Vector3();

  return {
    scene,
    sky,
    fog,
    sun,
    hemi,
    horizon,
    ground,
    parts,
    terrain,
    life,
    soul,
    lion,
    inkPass,
    streetBlocked,
    /** Size the ink targets with the canvas (CSS pixels and the pixel ratio). */
    setSize(w: number, h: number, pixel: number) {
      renderer.setSize(w, h, false);
      inkPass.setSize(w, h, pixel);
    },
    /** Stand the lion at `pos` (world space), facing `fwd` on `up`; `climbing` (0–1) tips it nose up a wall. */
    placeLion(pos: THREE_NS.Vector3, fwd: THREE_NS.Vector3, up: THREE_NS.Vector3, climbing: number) {
      lionF.copy(fwd).multiplyScalar(1 - climbing).addScaledVector(up, climbing).normalize();
      lionU.copy(up).multiplyScalar(1 - climbing).addScaledVector(fwd, -climbing).normalize();
      lionX.crossVectors(lionU, lionF);
      place.makeBasis(lionX, lionU, lionF).scale(lionScale).setPosition(pos);
      lion.group.matrix.copy(place);
      lion.group.matrixWorldNeedsUpdate = true;
    },
    /** The sun from unit direction `dir`, lighting the shadow box round `at`; the sky light stands on `up`. */
    aimSun(dir: Vec3, at: THREE_NS.Vector3, up: THREE_NS.Vector3) {
      sun.position.copy(sunV.set(dir[0], dir[1], dir[2]).multiplyScalar(SUN_DIST)).add(at);
      sun.target.position.copy(at);
      hemi.position.copy(up);
    },
    /** The sky dome on the camera, the far skyline toward it, the ground's own time. `up` is the viewer's up. */
    frameSky(clock: number, dt: number, camera: THREE_NS.PerspectiveCamera, up: THREE_NS.Vector3) {
      horizon.update(clock, dt, camera, up);
      ground.update?.(clock);
      sky.mesh.position.copy(camera.position);
      sky.uniforms.uUp.value.copy(up);
      sky.uniforms.uTime.value = clock;
    },
    /** Draw a frame; props behind the planet's limb seen from `cullFrom` are left out (cull.ts). */
    render(camera: THREE_NS.PerspectiveCamera, cullFrom: THREE_NS.Vector3 = camera.position) {
      parts.cull(cullFrom);
      inkPass.render(renderer, scene, camera);
    },
    dispose() {
      ramp.dispose();
      sky.dispose();
      horizon.dispose();
      ground.dispose();
      parts.dispose();
      signs.dispose();
      life.dispose();
      soul.dispose();
      lion.dispose();
      inkPass.dispose();
      sun.shadow.dispose();
    },
  };
}

