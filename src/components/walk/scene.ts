/*
 * The world as three.js: renderer, palette, light, ground, sky, props, life,
 * the lion and the ink pass, built once. The home hero (Walk.tsx) and the
 * footer's view of the Flatiron (FooterWorld.tsx) each build one and drive it their
 * own way: the hero with a follow camera and its stages, the footer from a
 * held pose (still.ts). What moves is the same in both: the people, the
 * traffic, the birds, the lion on its rounds.
 *
 * It is built in steps with the main thread given back between them, and its
 * shaders compile off it, so the page's own intro keeps moving. What the two
 * worlds can share (where every part stands) is worked out once.
 */
import type * as THREE_NS from 'three';
import { INK_LAYER, createInk } from './ink';
import { TONES, type Tone } from './kit';
import { buildWorld, isBlocked } from './layout';
import { createLife } from './life';
import { marginBlocked, marginParts } from './margin';
import { clearCrowns } from './masses';
import { fabricBlocked, fabricParts } from './fabric';
import { createFx } from './fx';
import { createCables, type Cables } from './cables';
import { layToys, shedders, type Playground, type Shedder } from './toys';
import { createToysView } from './toys-view';
import { createLion, growLion } from './lion';
import { joinTerrains, slices, turn } from './loading';
import { createSoul } from './soul';
import { SHADOW_INTENSITY, buildParts, sortParts, toonRamp, type PlacedPart, type ShapeData } from './render';
import { createGround } from './ground';
import { createHorizon } from './horizon';
import { createSigns } from './signs';
import { createSky } from './sky';
import { bridgeLegs } from './bridge-legs';
import { buildTerrain, type Solid } from './terrain';
import { createWaterView } from './water-view';
import { NIGHT, lightPanes } from './night';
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
  renderer.debug.checkShaderErrors = process.env.NODE_ENV === 'development'; // reading the logs waits for the compiler
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // crisp cel shadow shapes
  return renderer;
}

/** Every part of the world and its instance data, by screen size: the hero and the footer draw the same ones. */
const partsCache = new Map<string, { placed: PlacedPart[]; sorted: ShapeData[] }>();

/** Another plan for the same planet: what to leave out of it. `name` tells one plan from another. */
export type Replan = { name: string; keep: (part: PlacedPart) => boolean };

async function worldParts(THREE: Three, tones: Record<Tone, THREE_NS.Color>, small: boolean, night: boolean, replan?: Replan) {
  const key = `${small} ${night} ${replan?.name ?? ''}`, cached = partsCache.get(key);
  if (cached) return cached;
  // The streets of the loop, the blocks behind them (margin.ts) and the city over the rest of the planet (fabric.ts), in the same draws.
  const streets = buildWorld();
  await turn();
  // Three plans plant trees and build houses without knowing each other's: the crowns are pruned over all of them.
  const all = clearCrowns([...streets, ...marginParts({ small }), ...fabricParts({ small })]), placed = replan ? all.filter(replan.keep) : all;
  await turn();
  const sorted: ShapeData[] = [];
  for (const shape of sortParts(THREE, placed, tones)) {
    sorted.push(night ? { ...shape, color: lightPanes(shape.color, shape.matrix, tones.glass.toArray()) } : shape);
    await turn();
  }
  const made = { placed, sorted };
  partsCache.set(key, made);
  return made;
}

/** Parts to a slice of the climbing heights: ~30 ms each on a laptop. */
const TERRAIN_SLICE = 8000;
/** Longest to wait for the shaders before drawing anyway, ms. */
const COMPILE_WAIT = 3000;

export type World = Awaited<ReturnType<typeof createWorld>>;

export async function createWorld(THREE: Three, renderer: THREE_NS.WebGLRenderer, { small, night = false, replan }: { small: boolean; night?: boolean; replan?: Replan }) {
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
  const sky = createSky(THREE, night ? { top: hex(NIGHT.sky.top), horizon: hex(NIGHT.sky.horizon), cloud: hex(NIGHT.sky.cloud), cloudShade: hex(NIGHT.sky.cloudShade) } : { top: hex('#5eb2bb'), horizon: hex('#cfe8e2'), cloud: hex('#eef6f1'), cloudShade: hex('#a3d0cc') });
  scene.add(sky.mesh);
  const fog = new THREE.Fog(hex(night ? NIGHT.fog : '#cfe6e2'), 70, 220);
  scene.fog = fog;

  // ── Light: a morning sun and sky that travel with you ──────
  const hemi = new THREE.HemisphereLight(hex('#bfe3e6'), hex('#b89a78'), 0.45); // cool sky, warm bounce off stone and brick
  const sun = new THREE.DirectionalLight(hex('#ffd6a0'), 2.6); // a low morning sun
  if (night) {
    hemi.color.set(NIGHT.hemi.sky);
    hemi.groundColor.set(NIGHT.hemi.ground);
    hemi.intensity = NIGHT.hemi.intensity;
    sun.color.set(NIGHT.sun.color);
    sun.intensity = NIGHT.sun.intensity;
  }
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
    ...(night && { horizon: hex(NIGHT.fog) }),
  });
  ground.mesh.layers.enable(INK_LAYER);
  scene.add(ground.mesh);
  await turn();
  const horizon = createHorizon(THREE, { small, night: night ? NIGHT.far : undefined });
  scene.add(horizon.group);
  await turn();
  const { placed, sorted } = await worldParts(THREE, tones, small, night, replan);
  const parts = buildParts(THREE, placed, tones, ramp, sorted, night ? { skyHorizon: NIGHT.sky.horizon, skyZenith: NIGHT.sky.top } : undefined);
  parts.group.traverse((o) => o.layers.enable(INK_LAYER));
  scene.add(parts.group);
  await turn();
  // Heights of everything solid, for climbing (terrain.ts): the same parts the renderer draws. See loadTerrain.
  const heights: Solid[] = [];
  const terrain = joinTerrains(heights);
  let terrainReady = false, disposed = false;
  let play: { ground: Playground; cables: Cables; trees: Shedder[] } | null = null;
  const life = createLife(THREE, ramp, { small });
  scene.add(life.group);
  await turn();
  const soul = createSoul(THREE, ramp, { small });
  scene.add(soul.group);
  await turn();
  // Hand-painted signs (banners, street blades, the subway plate, ghost signs): one atlas, one draw.
  const signs = createSigns(THREE, ramp, { anisotropy: renderer.capabilities.getMaxAnisotropy() });
  signs.group.traverse((o) => o.layers.enable(INK_LAYER));
  scene.add(signs.group);
  await turn();

  // ── The lion ───────────────────────────────────────────────
  const fur = { coat: hex('#d1a063'), mane: hex('#a5581f'), paper: tones.cream };
  for (const growing = growLion(fur); !growing.next().done; ) await turn();
  const lion = createLion(THREE, ramp, fur);
  lion.group.traverse((o) => o.layers.enable(INK_LAYER));
  lion.group.matrixAutoUpdate = false;
  scene.add(lion.group);
  // Dust, speed lines, leaves (fx.ts) and the playthings (toys-view.ts): nothing drawn until someone plays.
  const fx = createFx(THREE, ramp, { cream: tones.cream, leaves: [tones.leaf, tones.leafDeep, hex('#c9a24e'), tones.leaf], ink: hex('#2a3236'), dust: hex('#e6d4b0') });
  scene.add(fx.group);
  await turn();
  const toys = createToysView(THREE, ramp, tones);
  scene.add(toys.group);
  // The bay's splashes (water-view.ts) and the bridges' feet (bridge-legs.ts): the player's alone, too.
  const water = createWaterView(THREE, ground.ripples);
  scene.add(water.group);
  const legParts = bridgeLegs(), legs = buildParts(THREE, legParts, tones, ramp);
  legs.group.traverse((o) => o.layers.enable(INK_LAYER));
  legs.group.visible = false;
  scene.add(legs.group);
  const streetBlocked = (p: Vec3) => isBlocked(p) || marginBlocked(p) || fabricBlocked(p);

  // ── Ink ────────────────────────────────────────────────────
  const inkPass = createInk(THREE, hex(night ? NIGHT.ink : '#2a3236'), small ? 2 : 4, parts.call, !night);

  const lionX = new THREE.Vector3(), lionF = new THREE.Vector3(), lionU = new THREE.Vector3(), place = new THREE.Matrix4();
  const LION = 1.6;
  const lionScale = new THREE.Vector3(LION, LION, LION);
  const sunV = new THREE.Vector3();
  const lens = new THREE.Frustum(), lensM = new THREE.Matrix4();
  const view = { planes: new Float32Array(24), sun: new Float32Array(24), focal: 1 };
  const planesOf = (f: THREE_NS.Frustum, out: Float32Array) => f.planes.forEach((p, i) => (p.normal.toArray(out, i * 4), (out[i * 4 + 3] = p.constant)));
  let pixelsHigh = 1;

  await turn();
  await Promise.race([inkPass.compile(renderer, scene, parts), new Promise((r) => setTimeout(r, COMPILE_WAIT))]);

  return {
    scene,
    ramp,
    tones,
    sky,
    fog,
    sun,
    hemi,
    horizon,
    ground,
    parts,
    terrain,
    /** Are the heights all in? Until then `terrain` answers for only some of what stands. */
    terrainReady: () => terrainReady,
    /** What there is to play with, once the heights are in. */
    play: () => play,
    toys,
    water,
    /** The bridges' feet, shown while he is played. */
    legs: legs.group,
    /** Work out the heights, a slice at a time. Only a view whose lion climbs needs them. */
    async loadTerrain() {
      for (const slice of slices(placed, TERRAIN_SLICE)) {
        await turn();
        if (disposed) return;
        heights.push(buildTerrain(THREE, slice));
      }
      heights.push(buildTerrain(THREE, legParts));
      await turn();
      if (disposed) return;
      const ground = layToys(terrain);
      await turn();
      play = { ground, cables: createCables(THREE, placed), trees: shedders() };
      terrainReady = true;
    },
    life,
    soul,
    lion,
    fx,
    inkPass,
    streetBlocked,
    /** Size the ink targets with the canvas (CSS pixels and the pixel ratio). */
    setSize(w: number, h: number, pixel: number) {
      renderer.setSize(w, h, false);
      inkPass.setSize(w, h, pixel);
      pixelsHigh = h * pixel;
    },
    /** Stand the lion at `pos` (world space), facing `fwd` on `up`; `climbing` (0–1) tips it nose up a wall, `side` (−1 a wall on its left, 1 on its right) lays it over to run along one. */
    placeLion(pos: THREE_NS.Vector3, fwd: THREE_NS.Vector3, up: THREE_NS.Vector3, climbing: number, side = 0) {
      lionF.copy(fwd).multiplyScalar(1 - climbing).addScaledVector(up, climbing).normalize();
      lionU.copy(up).multiplyScalar(1 - climbing).addScaledVector(fwd, -climbing).normalize();
      // Paws to the wall: it leans right over, away from it.
      if (side) lionU.applyAxisAngle(lionF, -side * 1.05);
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
    /** The sky dome on the camera, the far skyline toward it, the ground's own time. `up` is the viewer's up, `played` 0..1 how much of the played bay shows (ground.ts). */
    frameSky(clock: number, dt: number, camera: THREE_NS.PerspectiveCamera, up: THREE_NS.Vector3, played = 0) {
      horizon.update(clock, dt, camera, up);
      ground.update(clock, played);
      sky.mesh.position.copy(camera.position);
      sky.uniforms.uUp.value.copy(up);
      sky.uniforms.uTime.value = clock;
    },
    /** Draw a frame, leaving out the props it cannot show (cull.ts); `all` draws every one, to compare. */
    render(camera: THREE_NS.PerspectiveCamera, all = false) {
      if (all) parts.cull(sunV.set(0, 0, 0)); // from the planet's centre every prop shows
      else {
        camera.updateMatrixWorld();
        planesOf(lens.setFromProjectionMatrix(lensM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)), view.planes);
        sun.updateMatrixWorld();
        sun.target.updateMatrixWorld();
        sun.shadow.updateMatrices(sun);
        planesOf(sun.shadow.getFrustum(), view.sun);
        view.focal = (camera.projectionMatrix.elements[5] * pixelsHigh) / 2;
        parts.cull(camera.position, view);
      }
      inkPass.render(renderer, scene, camera);
    },
    dispose() {
      disposed = true;
      ramp.dispose();
      sky.dispose();
      horizon.dispose();
      ground.dispose();
      parts.dispose();
      signs.dispose();
      life.dispose();
      soul.dispose();
      lion.dispose();
      fx.dispose();
      toys.dispose();
      water.dispose();
      legs.dispose();
      inkPass.dispose();
      sun.shadow.dispose();
    },
  };
}

