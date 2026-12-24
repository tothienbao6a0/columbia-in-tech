/**
 * Turns placed props into three.js: every part of a shape in one
 * InstancedMesh, sorted by tile of the planet so what a frame cannot show
 * is left out of the draw (cull.ts), colour per instance, in a toon
 * material with a three-step light ramp (lit, half, shade), like Messenger's cel look. Outlines come
 * from the ink pass (ink.ts). Positions: a part's base point in the prop's
 * frame, bent onto the planet so tall things stand up along the local up.
 *
 * Two per-instance attributes ride along with every shape's InstancedMesh
 * (one draw call per shape, two for round ones: see coarseGeometryFor):
 *   aBend  vec4  xyz = the tree crown's centre in world space, w = the
 *                crown's bounding radius (m) for a foliage clump, 0 for
 *                everything else. Foliage shades with the crown's normal,
 *                normalize(world − centre), so a tree reads as one mass with
 *                one terminator; its rim is pushed out by a little noise so
 *                it is ragged, not round; and it takes cast shadows on its
 *                bounding shell, so no clump shadows its neighbours (each
 *                clump's underside would otherwise sit in its own shadow on
 *                the lit side of the crown, and the grapes come back).
 *   aMat   float a material id from the part's tone (MAT): glass reflects a
 *                sky gradient, brick and brownstone get course lines.
 * The ink pass (ink.ts) reads the same attributes through BEND_GLSL, so
 * the outlines move with the displaced rims and skip the clump seams.
 */
import { CULL, emptyPlan, enclose, packRuns, planHolds, planTiles, tileOf, type Run, type Stream, type View } from './cull';
import { withNearFade } from './fade';
import type * as THREE_NS from 'three';
import { SHOCK } from './roar';
import { isVehicle, type Part, type Shape, type Tone } from './kit';
import { vehicleGeometry, withCoat } from './vehicle-mesh';
import { R, norm, type Vec3 } from './world';

type Three = typeof THREE_NS;

/**
 * A prop's frame. `bent` props (long strips laid along the road) follow the
 * curve part by part; every other prop stands rigid, as one object. `tree`:
 * its crown is pruned clear of the buildings (masses.ts).
 */
export type PropFrame = { origin: Vec3; x: Vec3; y: Vec3; z: Vec3; bent?: boolean; scale?: number; tree?: boolean };
/**
 * A part that may belong to a tree crown: `canopy` is the crown's centre and
 * bounding radius in the prop frame (metres). Set it explicitly in the prop
 * data (never guessed from the tone: the subway globes are 'leaf' spheres too).
 */
export type Canopy = { centre: [number, number, number]; radius: number };
export type CanopyPart = Part & { canopy?: Canopy };
export type PlacedPart = { frame: PropFrame; part: CanopyPart };

/**
 * The light ramp, indexed by 0.5 + 0.5·N·L: a cool teal shade, a thin
 * half-tone at the terminator, then warm light. Its colour multiplies the
 * light, so shade sides and cast shadows go teal (as in Messenger) instead
 * of just darker.
 */
export const RAMP = { size: 16, shadeTo: 0.55, halfTo: 0.62, shade: [104, 134, 148], half: [200, 210, 206], lit: [255, 243, 220] } as const;

export function rampTexel(i: number): readonly number[] {
  const t = (i + 0.5) / RAMP.size;
  return t < RAMP.shadeTo ? RAMP.shade : t < RAMP.halfTo ? RAMP.half : RAMP.lit;
}

const rampLuma = (c: readonly number[]) => (0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!) / 255;

/**
 * The sun's `shadow.intensity`, so a cast shadow lands on the shade band's value instead of black.
 * three multiplies the direct light by mix(1, shadow, intensity); at the default 1 a shadowed face kept
 * only the ambient fill, about a fifth of the lit value, so every shadow across the road read as a navy
 * slab, far darker than the shade sides of the buildings casting it. Cel shading has one shade.
 */
export const SHADOW_INTENSITY = 1 - rampLuma(RAMP.shade) / rampLuma(RAMP.lit);

export function toonRamp(THREE: Three) {
  const data = new Uint8Array(RAMP.size * 4);
  for (let i = 0; i < RAMP.size; i++) data.set([...rampTexel(i), 255], i * 4);
  const tex = new THREE.DataTexture(data, RAMP.size, 1, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function wedgeGeometry(THREE: Three) {
  // Low edge at z = −0.5 (y = 0), high edge at z = +0.5 (y = 1), base 1 × 1.
  const v = [
    [-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5], // base
    [-0.5, 1, 0.5], [0.5, 1, 0.5], // ridge
  ];
  // Wound counter-clockwise seen from outside, so normals point out.
  const faces = [
    [0, 1, 2], [0, 2, 3], // bottom (−y)
    [3, 2, 5], [3, 5, 4], // back (+z)
    [0, 5, 1], [0, 4, 5], // slope (up and toward −z)
    [0, 3, 4], // left end (−x)
    [1, 5, 2], // right end (+x)
  ];
  const pos: number[] = [];
  for (const f of faces) for (const i of f) pos.push(...v[i]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function geometryFor(THREE: Three, shape: Shape): THREE_NS.BufferGeometry {
  switch (shape) {
    case 'box':
      return new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    case 'cylinder':
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 20).translate(0, 0.5, 0);
    case 'cone':
      return new THREE.ConeGeometry(0.5, 1, 20).translate(0, 0.5, 0);
    case 'sphere':
      // 3,900 spheres (crowns, heads, lamps, the city's trees): at 24×15 they were 2.6 M triangles a pass and
      // the frame went from 8 ms to 34. Crowns shade as one mass now (aBend), so 16×10 no longer shows facets.
      return new THREE.SphereGeometry(0.5, 16, 10).translate(0, 0.5, 0);
    case 'dome':
      return new THREE.SphereGeometry(0.5, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    case 'pyramid':
      return new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0);
    case 'wedge':
      return wedgeGeometry(THREE);
    case 'torus':
      return new THREE.TorusGeometry(0.4, 0.1, 6, 16).rotateX(Math.PI / 2); // 2,200 rings: keep them light
    default:
      return vehicleGeometry(THREE, shape);
  }
}

/**
 * The same shape with fewer sides, for parts a few pixels across (cull.ts LOD). Null draws it whole at every size, which is
 * right for a box and safe for any new shape; one with hundreds of triangles is worth a case here.
 */
export function coarseGeometryFor(THREE: Three, shape: Shape): THREE_NS.BufferGeometry | null {
  switch (shape) {
    case 'cylinder':
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 8).translate(0, 0.5, 0);
    case 'cone':
      return new THREE.ConeGeometry(0.5, 1, 8).translate(0, 0.5, 0);
    case 'sphere':
      return new THREE.SphereGeometry(0.5, 8, 6).translate(0, 0.5, 0);
    case 'dome':
      return new THREE.SphereGeometry(0.5, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2);
    case 'torus':
      return new THREE.TorusGeometry(0.4, 0.1, 4, 10).rotateX(Math.PI / 2);
    default:
      return isVehicle(shape) ? vehicleGeometry(THREE, shape, true) : null;
  }
}

/**
 * Stand a part on the planet.
 *
 * Rigid props (buildings, anything facing the road): the part sits in the
 * prop's own flat frame, so a building stays one solid object. (Bending each
 * part from its own base fans tall buildings apart: a window 30 m up at
 * 13.5 m from the origin landed 4.8 m off its wall on an 85 m planet.)
 *
 * Bent props (long strips laid along the road): each part's base is pushed
 * onto the sphere and stood up along the local up there, so a 40 m walk
 * follows the curve. Safe because their tall pieces (lamps) share one base.
 */
export function partMatrix(THREE: Three, frame: PropFrame, part: Part, out: THREE_NS.Matrix4) {
  const [px, py, pz] = part.at;
  if (!frame.bent) {
    const k = frame.scale ?? 1;
    const vx = new THREE.Vector3(...frame.x), vy = new THREE.Vector3(...frame.y), vz = new THREE.Vector3(...frame.z);
    const p = new THREE.Vector3(...frame.origin).addScaledVector(vx, px * k).addScaledVector(vy, py * k).addScaledVector(vz, pz * k);
    out.makeBasis(vx, vy, vz).setPosition(p);
    const [rx, ry, rz] = part.rot ?? [0, 0, 0];
    if (rx || ry || rz) out.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
    return out.scale(new THREE.Vector3(part.size[0] * k, part.size[1] * k, part.size[2] * k));
  }
  const flat: Vec3 = [0, 1, 2].map((k) => frame.origin[k] + frame.x[k] * px + frame.z[k] * pz) as Vec3;
  const up = norm(flat);
  const base: Vec3 = up.map((v) => v * (R + py)) as Vec3;
  const vy = new THREE.Vector3(...up);
  const vx = new THREE.Vector3(...frame.x).addScaledVector(vy, -new THREE.Vector3(...frame.x).dot(vy)).normalize();
  const vz = new THREE.Vector3().crossVectors(vx, vy);
  out.makeBasis(vx, vy, vz).setPosition(...base);
  const [rx, ry, rz] = part.rot ?? [0, 0, 0];
  if (rx || ry || rz) out.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  return out.scale(new THREE.Vector3(...part.size));
}

/* ── Material variety ─────────────────────────────────────────────── */

/** Per-instance material ids (aMat). Everything not listed is plain toon. */
export const MAT = { plain: 0, glass: 1, brick: 2, brownstone: 3 } as const;

export function materialId(tone: Tone): number {
  return tone === 'glass' ? MAT.glass : tone === 'brick' ? MAT.brick : tone === 'brownstone' ? MAT.brownstone : MAT.plain;
}

/**
 * Surface treatments, in metres where they are lengths.
 * Glass mixes `glassSky` of a sky gradient picked by the reflected ray's
 * height, plus a faint diagonal glint. Masonry gets a course line every
 * `course` m at `courseAlpha` of the ink, gone by `courseFadeFar` m. Every
 * part darkens to `contactFloor` where it meets the ground, recovering by
 * `contactHeight` m up. The sky and ink colours mirror the ones Walk.tsx
 * gives createSky and createInk; change them together.
 */
export const SURFACE = {
  glassSky: 0.45,
  glint: 0.16,
  skyHorizon: '#cfe8e2',
  skyZenith: '#5eb2bb',
  course: 0.6,
  courseAlpha: 0.15,
  courseFadeNear: 15,
  courseFadeFar: 25,
  courseInk: '#2a3236',
  contactFloor: 0.82,
  contactHeight: 1.2,
} as const;

/** Contact darkening factor at `h` metres above the planet's surface (mirrors the GLSL). */
export function contactShade(h: number): number {
  const t = Math.min(1, Math.max(0, h / SURFACE.contactHeight));
  const s = t * t * (3 - 2 * t);
  return SURFACE.contactFloor + (1 - SURFACE.contactFloor) * s;
}

/** Course-line opacity at `dist` metres from the eye, before the line's own coverage (mirrors the GLSL). */
export function courseFade(dist: number): number {
  const t = Math.min(1, Math.max(0, (dist - SURFACE.courseFadeNear) / (SURFACE.courseFadeFar - SURFACE.courseFadeNear)));
  return SURFACE.courseAlpha * (1 - t * t * (3 - 2 * t));
}

/* ── Foliage ──────────────────────────────────────────────────────── */

/**
 * Foliage clumps: `jitter` is the most a rim vertex is pushed out, as a
 * fraction of the clump's diameter (the unit shapes have diameter 1, so it
 * is applied before the instance scale); `freq` is the noise's frequency
 * over that unit shape. Outward only: a vertex pushed inside the clump
 * would fall in the shadow of the undisplaced shadow caster and blotch the
 * lit side. `clumpNormal` keeps a little of each clump's own normal in the
 * toon shading so the one terminator wavers round the clumps instead of
 * cutting a perfect circle (the ink pass uses the crown normal alone).
 * `shut` and `open` are how near a crown's middle, in its own radii, the line
 * from the camera to a played lion comes when it has drawn right in, and when
 * it starts to: from the roofs and out of a leap a tree would fill the frame.
 */
export const FOLIAGE = { jitter: 0.1, freq: 3.5, clumpNormal: 0.25, shut: 0.75, open: 1.3 } as const;

/** A point in a prop's frame, in world space: the same mapping partMatrix gives a part's base. */
export function framePoint(frame: PropFrame, p: readonly [number, number, number]): Vec3 {
  const [px, py, pz] = p;
  if (!frame.bent) {
    const k = frame.scale ?? 1;
    return [0, 1, 2].map((i) => frame.origin[i] + (frame.x[i] * px + frame.y[i] * py + frame.z[i] * pz) * k) as Vec3;
  }
  const flat: Vec3 = [0, 1, 2].map((i) => frame.origin[i] + frame.x[i] * px + frame.z[i] * pz) as Vec3;
  return norm(flat).map((v) => v * (R + py)) as Vec3;
}

/** The aBend value for a part: its crown's centre in world space and radius in metres, or all zero for a solid. */
export function bendFor(frame: PropFrame, part: CanopyPart): [number, number, number, number] {
  if (!part.canopy) return [0, 0, 0, 0];
  const [x, y, z] = framePoint(frame, part.canopy.centre);
  return [x, y, z, part.canopy.radius * (frame.bent ? 1 : (frame.scale ?? 1))];
}

/** A number as a GLSL float literal. */
const glf = (x: number) => (Number.isInteger(x) ? x.toFixed(1) : String(x));

/**
 * Shared by the toon material and the ink normal pass, so both displace a
 * foliage rim identically and the outline sits on the rim the eye sees. The
 * hash is arithmetic only (no sin), so both programs compute the same bits.
 */
export const BEND_GLSL = /* glsl */ `
attribute vec4 aBend;
attribute float aMat;
#ifdef PLAYED
uniform vec4 uPrey;
uniform vec3 uPreyEye;
#endif
float bendHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float bendNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 u = fract(p);
  u = u * u * (3.0 - 2.0 * u);
  float a = mix(bendHash(i), bendHash(i + vec3(1.0, 0.0, 0.0)), u.x);
  float b = mix(bendHash(i + vec3(0.0, 1.0, 0.0)), bendHash(i + vec3(1.0, 1.0, 0.0)), u.x);
  float c = mix(bendHash(i + vec3(0.0, 0.0, 1.0)), bendHash(i + vec3(1.0, 0.0, 1.0)), u.x);
  float d = mix(bendHash(i + vec3(0.0, 1.0, 1.0)), bendHash(i + vec3(1.0, 1.0, 1.0)), u.x);
  return mix(mix(a, b, u.y), mix(c, d, u.y), u.z);
}
/* Each clump's own seed: where its instance stands. */
vec3 bendSeed(mat4 m) { return fract(m[3].xyz * 0.0731) * 97.0; }
/* Push a unit-shape vertex out along its normal by up to ${glf(FOLIAGE.jitter)} of the clump's diameter. */
vec3 foliageJitter(vec3 p, vec3 n, vec3 seed) {
#ifndef PLAYED
  return p + n * (${glf(FOLIAGE.jitter)} * bendNoise(p * ${glf(FOLIAGE.freq)} + seed));
#else
  p += n * (${glf(FOLIAGE.jitter)} * bendNoise(p * ${glf(FOLIAGE.freq)} + seed));
  // A crown between the camera and him draws its leaves in as he goes by.
  vec3 way = uPrey.xyz - uPreyEye;
  vec3 off = uPreyEye + way * clamp(dot(aBend.xyz - uPreyEye, way) / max(dot(way, way), 0.01), 0.0, 1.0) - aBend.xyz;
  return mix(vec3(0.0, 0.5, 0.0), p, mix(1.0, smoothstep(${glf(FOLIAGE.shut)}, ${glf(FOLIAGE.open)}, length(off) / aBend.w), uPrey.w));
#endif
}
`;

const rgbOf = (THREE: Three, hex: string) => new THREE.Color(hex);

/** The GLSL buildParts splices into MeshToonMaterial. Exported for tests. */
export function partsShader() {
  const vertexDecl = /* glsl */ `
${BEND_GLSL}
varying vec3 vPartWorld;
varying float vPartMat;
varying float vPartCourse;
`;
  const vertexJitter = /* glsl */ `
#ifdef USE_INSTANCING
  vec3 partSeed = bendSeed(instanceMatrix);
#else
  vec3 partSeed = vec3(0.0);
#endif
if (aBend.w > 0.0) transformed = foliageJitter(transformed, normal, partSeed);
`;
  const vertexWorld = /* glsl */ `
vec4 partWorld = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  partWorld = instanceMatrix * partWorld;
  vec3 partUp = normalize(mat3(modelMatrix) * instanceMatrix[1].xyz);
#else
  vec3 partUp = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
#endif
partWorld = modelMatrix * partWorld;
vPartWorld = partWorld.xyz;
vPartMat = aMat;
vPartCourse = dot(partWorld.xyz, partUp); // height up the part's own axis: level courses across a facade
if (aBend.w > 0.0) {
  vec3 crownN = normalize(mat3(viewMatrix) * (partWorld.xyz - aBend.xyz));
  vNormal = normalize(mix(crownN, normalize(vNormal), ${glf(FOLIAGE.clumpNormal)}));
}
`;
  const vertexShadow = /* glsl */ `
#ifdef USE_SHADOWMAP
  // A crown takes cast shadows on its bounding shell: from there no clump of
  // its own lies between it and the sun, but buildings and other trees still do.
  if (aBend.w > 0.0) worldPosition.xyz = aBend.xyz + normalize(worldPosition.xyz - aBend.xyz) * aBend.w;
#endif
`;
  const fragmentDecl = /* glsl */ `
varying vec3 vPartWorld;
varying float vPartMat;
varying float vPartCourse;
uniform vec3 uSkyHorizon;
uniform vec3 uSkyZenith;
uniform vec3 uCourseInk;
#ifdef PLAYED
uniform vec4 uCall;
uniform float uCallReach;
float paneHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
#endif
`;
  const fragmentSurface = /* glsl */ `
{
  vec3 partUp = normalize(vPartWorld);
  vec3 partN = inverseTransformDirection(normal, viewMatrix);
  float partDist = length(vViewPosition);
  int partMat = int(vPartMat + 0.5);
  if (partMat == ${MAT.glass}) {
    // Glass: the sky it reflects, from horizon to zenith, and a faint diagonal glint.
    vec3 partRay = reflect(normalize(vPartWorld - cameraPosition), partN);
    vec3 partSky = mix(uSkyHorizon, uSkyZenith, smoothstep(-0.05, 0.75, dot(partRay, partUp)));
    outgoingLight = mix(outgoingLight, partSky, ${glf(SURFACE.glassSky)});
    vec3 viewRay = reflect(normalize(-vViewPosition), normal);
    float band = fract((viewRay.x + viewRay.y) * 2.2 + 0.35);
    float glint = smoothstep(0.0, 0.025, band) * (1.0 - smoothstep(0.05, 0.085, band));
    outgoingLight = mix(outgoingLight, vec3(1.0), glint * ${glf(SURFACE.glint)});
#ifdef PLAYED
    if (uCall.w >= 0.0) {
      // Someone roared: the lights come on as it passes, pane by pane, and go out again in their own time.
      vec3 pane = floor(vPartWorld / 2.3);
      float own = paneHash(pane), far = distance(vPartWorld, uCall.xyz), since = uCall.w - far / ${glf(SHOCK.speed)} - 0.35 * own;
      float lit = step(far, uCallReach) * step(0.25, own) * smoothstep(0.0, 0.08, since) * (1.0 - smoothstep(1.8 + 2.0 * own, 2.3 + 2.0 * own, since));
      outgoingLight = mix(outgoingLight, vec3(1.0, 0.8, 0.42), 0.9 * lit);
    }
#endif
  } else if (partMat == ${MAT.brick} || partMat == ${MAT.brownstone}) {
    // Masonry: a course line every ${glf(SURFACE.course)} m on upright faces, gone with distance.
    float lineW = max(fwidth(vPartCourse), 0.02);
    float off = abs(fract(vPartCourse / ${glf(SURFACE.course)} + 0.5) - 0.5) * ${glf(SURFACE.course)};
    float line = 1.0 - smoothstep(lineW * 0.5, lineW * 1.5, off);
    float upright = 1.0 - smoothstep(0.5, 0.9, abs(dot(partN, partUp)));
    float fade = ${glf(SURFACE.courseAlpha)} * (1.0 - smoothstep(${glf(SURFACE.courseFadeNear)}, ${glf(SURFACE.courseFadeFar)}, partDist));
    outgoingLight = mix(outgoingLight, uCourseInk, line * upright * fade);
  }
  // Contact darkening: everything settles into the ground it stands on.
  outgoingLight *= mix(${glf(SURFACE.contactFloor)}, 1.0, smoothstep(0.0, ${glf(SURFACE.contactHeight)}, length(vPartWorld) - ${glf(R)}));
}
`;
  return { vertexDecl, vertexJitter, vertexWorld, vertexShadow, fragmentDecl, fragmentSurface };
}

/** Patch MeshToonMaterial's source with partsShader(); throws if three's chunks moved. */
export function patchToon(vertex: string, fragment: string) {
  const g = partsShader();
  const swap = (src: string, chunk: string, add: string, after = true) => {
    const tag = `#include <${chunk}>`;
    if (!src.includes(tag)) throw new Error(`walk parts shader: three no longer has ${tag}`);
    return src.replace(tag, after ? `${tag}\n${add}` : `${add}\n${tag}`);
  };
  let v = swap(vertex, 'common', g.vertexDecl);
  v = swap(v, 'begin_vertex', g.vertexJitter);
  v = swap(v, 'project_vertex', g.vertexWorld);
  v = swap(v, 'worldpos_vertex', g.vertexShadow);
  let f = swap(fragment, 'common', g.fragmentDecl);
  f = swap(f, 'opaque_fragment', g.fragmentSurface, false);
  return { vertexShader: v, fragmentShader: f };
}

/** One shape's instances, in tile order, biggest first within a tile: read only, so two worlds can draw from one copy. */
export type ShapeData = {
  shape: Shape;
  matrix: Float32Array;
  color: Float32Array;
  bend: Float32Array;
  mat: Float32Array;
  radii: Float32Array;
  runs: Run[];
  spheres: Float32Array;
};

/** Work out every shape's instances, one shape at a time (a generator, so a page can paint in between). */
export function* sortParts(THREE: Three, placed: readonly PlacedPart[], tones: Record<Tone, THREE_NS.Color>): Generator<ShapeData> {
  const byShape = new Map<Shape, PlacedPart[]>();
  for (const p of placed) {
    const list = byShape.get(p.part.shape);
    if (list) list.push(p);
    else byShape.set(p.part.shape, [p]);
  }
  const m = new THREE.Matrix4(), c = new THREE.Vector3();
  for (const [shape, all] of byShape) {
    const geo = geometryFor(THREE, shape);
    geo.computeBoundingSphere();
    const bound = geo.boundingSphere!;
    geo.dispose();
    const n = all.length;
    const matrices = new Float32Array(n * 16), colors = new Float32Array(n * 3), bend = new Float32Array(n * 4), mat = new Float32Array(n);
    const centres = new Float32Array(n * 3), radii = new Float32Array(n), tile = new Int32Array(n);
    all.forEach(({ frame, part }, i) => {
      partMatrix(THREE, frame, part, m);
      if (isVehicle(shape)) m.scale(c.set(part.size[1] / part.size[0], 1, part.size[1] / part.size[2])); // one scale: the ink pass bends stretched normals
      m.toArray(matrices, i * 16);
      tones[part.tone].toArray(colors, i * 3);
      bend.set(bendFor(frame, part), i * 4);
      mat[i] = materialId(part.tone);
      c.copy(bound.center).applyMatrix4(m).toArray(centres, i * 3);
      radii[i] = bound.radius * m.getMaxScaleOnAxis() * (1 + CULL.pad);
      tile[i] = tileOf([m.elements[12], m.elements[13], m.elements[14]]);
    });
    const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => tile[a] - tile[b] || radii[b] - radii[a] || a - b);
    const sorted = (src: Float32Array, k: number) => {
      const out = new Float32Array(src.length);
      order.forEach((from, to) => {
        for (let j = 0; j < k; j++) out[to * k + j] = src[from * k + j];
      });
      return out;
    };
    const sortedCentres = sorted(centres, 3), sortedRadii = sorted(radii, 1);
    const runs: Run[] = [], spheres: number[] = [];
    for (let i = 0; i < n; ) {
      let j = i;
      while (j < n && tile[order[j]] === tile[order[i]]) j++;
      const s = enclose(sortedCentres.subarray(i * 3, j * 3), sortedRadii.subarray(i, j));
      runs.push({ start: i, count: j - i });
      spheres.push(...s.centre, s.radius);
      i = j;
    }
    yield { shape, matrix: sorted(matrices, 16), color: sorted(colors, 3), bend: sorted(bend, 4), mat: sorted(mat, 1), radii: sortedRadii, runs, spheres: Float32Array.from(spheres) };
  }
}

/** One InstancedMesh with room for all of a shape's instances, and the packing of its buffers. */
function instanced(THREE: Three, geo: THREE_NS.BufferGeometry, material: THREE_NS.Material, data: ShapeData) {
  const n = data.radii.length;
  const mesh = new THREE.InstancedMesh(geo, material, n);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  const aBend = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), aMat = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
  geo.setAttribute('aBend', aBend);
  geo.setAttribute('aMat', aMat);
  const attrs: THREE_NS.InstancedBufferAttribute[] = [mesh.instanceMatrix, mesh.instanceColor, aBend, aMat];
  const streams: Stream[] = attrs.map((a, k) => ({ src: [data.matrix, data.color, data.bend, data.mat][k], dst: a.array as Float32Array, stride: a.itemSize }));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false; // its instances span the planet: cull() does the culling
  let drawn = 0, casting = 0;
  // The shadow pass draws only the instances packed first, the ones in the sun's box.
  mesh.onBeforeShadow = () => void (mesh.count = casting);
  mesh.onAfterShadow = () => void (mesh.count = drawn);
  return {
    mesh,
    /** What it draws from. */
    streams,
    /** Draw `casters`, then `rest`. */
    pack(casters: readonly Run[], rest: readonly Run[]) {
      casting = casters.reduce((sum, r) => sum + r.count, 0);
      drawn = mesh.count = packRuns([...casters, ...rest], streams);
      mesh.visible = drawn > 0;
      if (!drawn) return; // a range of length 0 would upload the whole buffer (WebGL2 reads 0 as "to the end")
      for (const a of attrs) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, drawn * a.itemSize);
        a.needsUpdate = true;
      }
    },
  };
}

/**
 * A roar going out over the town: every pane it passes lights, for a while. `uCall` is where it broke (world space)
 * and how many seconds ago (−1: none), `uCallReach` how far it carries, metres. `uPrey` is the lion being played (w 0..1:
 * how much, 0 nobody is) and `uPreyEye` where he is seen from: tree crowns make way for that (FOLIAGE.shut).
 */
export const createCall = (THREE: Three) => ({ uCall: { value: new THREE.Vector4(0, 0, 0, -1) }, uCallReach: { value: 0 }, uPrey: { value: new THREE.Vector4(0, 0, 0, 0) }, uPreyEye: { value: new THREE.Vector3() } });
export type Call = ReturnType<typeof createCall>;
/** The sky that glass gives back. */
export type Reflected = { readonly skyHorizon: string; readonly skyZenith: string };

/**
 * The toon material parts are drawn in; `coated` for vehicles, whose meshes carry their own colours (vehicle-mesh.ts).
 * `played`: the one that answers him (`call`). It is a program of its own because a compiler given one word of it rounds
 * the page's own crowns differently, even with nobody playing: a pixel or two on a phone.
 */
export function partsMaterial(THREE: Three, ramp: THREE_NS.Texture, coated = false, call: Call = createCall(THREE), played = false, sky: Reflected = SURFACE) {
  const material = new THREE.MeshToonMaterial({ gradientMap: ramp });
  if (played) material.defines = { ...material.defines, PLAYED: '' };
  const uniforms = {
    uSkyHorizon: { value: rgbOf(THREE, sky.skyHorizon) },
    uSkyZenith: { value: rgbOf(THREE, sky.skyZenith) },
    uCourseInk: { value: rgbOf(THREE, SURFACE.courseInk) },
    ...call,
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    Object.assign(shader, patchToon(shader.vertexShader, shader.fragmentShader));
    if (coated) shader.vertexShader = withCoat(shader.vertexShader);
    shader.fragmentShader = withNearFade(shader.fragmentShader);
  };
  material.customProgramCacheKey = () => (coated ? 'morningside-vehicles' : 'morningside-parts');
  return material;
}

export function buildParts(
  THREE: Three,
  placed: readonly PlacedPart[],
  tones: Record<Tone, THREE_NS.Color>,
  ramp: THREE_NS.Texture,
  sorted: Iterable<ShapeData> = sortParts(THREE, placed, tones),
  sky: Reflected = SURFACE,
) {
  const group = new THREE.Group();
  const call = createCall(THREE), material = partsMaterial(THREE, ramp, false, call, false, sky), played = partsMaterial(THREE, ramp, false, call, true, sky), coated = partsMaterial(THREE, ramp, true, undefined, false, sky);
  const disposables: { dispose(): void }[] = [material, played, coated];
  const shapes = [...sorted].map((data) => {
    const geo = geometryFor(THREE, data.shape), coarseGeo = coarseGeometryFor(THREE, data.shape);
    const look = isVehicle(data.shape) ? coated : material;
    const full = instanced(THREE, geo, look, data), coarse = coarseGeo && instanced(THREE, coarseGeo, look, data);
    full.pack(data.runs, []);
    coarse?.pack([], []);
    for (const d of [full, coarse]) if (d) group.add(d.mesh), disposables.push(d.mesh.geometry, d.mesh);
    const n = data.runs.length;
    const packed = emptyPlan(n);
    data.runs.forEach((r, i) => ((packed.drawn[i] = packed.full[i] = r.count), (packed.casts[i] = 1), (packed.total += r.count)));
    return { tiles: { ...data, coarse: !!coarse }, full, coarse, packed, need: emptyPlan(n), ahead: emptyPlan(n) };
  });
  const eyeV: Vec3 = [0, 0, 0], at = new THREE.Matrix4();
  return {
    group,
    /**
     * Take one part out of the picture (true: it has been knocked loose, and is drawn elsewhere) or put it back. The
     * instances are shared with the page's other world, so the first time a shape loses one it takes its own copy.
     */
    take({ frame, part }: PlacedPart, away: boolean) {
      const sh = shapes.find((x) => x.tiles.shape === part.shape);
      if (!sh) return;
      const { matrix, radii } = sh.tiles, e = partMatrix(THREE, frame, part, at).elements;
      const own = sh.full.streams[0].src === matrix ? matrix.slice() : sh.full.streams[0].src;
      sh.full.streams[0].src = own;
      if (sh.coarse) sh.coarse.streams[0].src = own;
      for (let i = 0; i < radii.length; i++)
        if (Math.abs(matrix[i * 16 + 12] - e[12]) + Math.abs(matrix[i * 16 + 13] - e[13]) + Math.abs(matrix[i * 16 + 14] - e[14]) < 1e-3 && Math.abs(matrix[i * 16 + 5] - e[5]) + Math.abs(matrix[i * 16] - e[0]) < (isVehicle(part.shape) ? 9 : 1e-3)) {
          if (away) own.fill(0, i * 16, i * 16 + 16);
          else own.set(matrix.subarray(i * 16, i * 16 + 16), i * 16);
        }
      sh.packed.total = Infinity; // whatever is packed is stale
    },
    call,
    /** Draw in the material that answers him (true), or the page's own (false). */
    play(on: boolean) {
      const look = on ? played : material;
      for (const { full, coarse } of shapes) for (const d of [full, coarse]) if (d && d.mesh.material !== coated) d.mesh.material = look;
    },
    /**
     * Draw only what a frame seen from `eye` can show (cull.ts; world space, the group stays at the origin): with a
     * `view`, what is in it or casts into it, at the detail its size on screen needs; without, all that clears the
     * planet's limb. Call before each frame's render; it repacks a shape's buffers only when they fall short.
     */
    cull(eye: THREE_NS.Vector3, view: View | null = null) {
      eye.toArray(eyeV);
      for (const sh of shapes) {
        const { tiles, need, ahead } = sh;
        planTiles(tiles, eyeV, view, R, need, ahead);
        if (planHolds(sh.packed, need, ahead)) continue;
        const take = (from: ArrayLike<number> | null, to: ArrayLike<number>, casts: number): Run[] =>
          tiles.runs.map((r, i) => ({ start: r.start + (from ? from[i] : 0), count: ahead.casts[i] === casts ? to[i] - (from ? from[i] : 0) : 0 }));
        sh.full.pack(take(null, ahead.full, 1), take(null, ahead.full, 0));
        sh.coarse?.pack(take(ahead.full, ahead.drawn, 1), take(ahead.full, ahead.drawn, 0));
        [sh.packed, sh.ahead] = [ahead, sh.packed];
      }
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
